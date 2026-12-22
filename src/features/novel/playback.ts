import type { NovelAudioPart, NovelAudioWait, NovelLanguage, NovelSegment } from "@/types/novel/reader";
import { novelTranslation } from "@/features/novel/translationLanguage";

export interface PlaybackState {
    status: "idle" | "loading" | "playing" | "paused" | "waiting" | "error" | "ended";
    segmentId: string | null;
    index: number;
    count: number;
    error: string | null;
    audioWait?: NovelAudioWait | null;
    firstAudioPlayableMs: number | null;
    firstAudioPlayingMs: number | null;
    firstAudioResponseMs: number | null;
    firstAudioHeadersMs: number | null;
    firstAudioDecodeMs: number | null;
    firstAudioBufferMs: number | null;
    firstAudioCacheHit: boolean | null;
    gapsMs: number[];
    /** 원문 음성의 요청·수신·재생 시각과 최종 응답의 처리 시간만 기록한다. */
    delivery?: number[][];
    positionSeconds: number;
    bufferedSeconds: number;
    bufferedSegments: number;
}

interface Dependencies {
    fetchAudio: (
        segmentId: string,
        language: NovelLanguage,
        partIndex: number,
        signal: AbortSignal,
        bufferMs?: number,
        afterSegmentId?: string,
        retryAttempt?: number,
        batchNextSegmentIds?: string[],
        onWait?: (stage: NovelAudioWait) => void,
    ) => Promise<NovelAudioPart>;
    allowOpeningLookahead?: boolean;
    allowContinuousLookahead?: boolean;
    deferColdOpeningFollowUp?: boolean;
    allowBatchOverlap?: boolean;
    /** 원문 Qwen 플레이어가 묶음을 지정한다. 미지정 호출자는 단건 계약을 유지한다. */
    synthesisMode?: "single" | "batch";
    createAudio: (url: string) => HTMLAudioElement;
    createUrl: (blob: Blob) => string;
    revokeUrl: (url: string) => void;
    now: () => number;
    onChange: (state: PlaybackState) => void;
}

const initialAudioMetrics = {
    firstAudioPlayableMs: null, firstAudioPlayingMs: null, firstAudioResponseMs: null, firstAudioHeadersMs: null,
    firstAudioDecodeMs: null, firstAudioBufferMs: null, firstAudioCacheHit: null,
};

export const initialPlayback: PlaybackState = {
    status: "idle", segmentId: null, index: 0, count: 0, error: null, audioWait: null,
    ...initialAudioMetrics, gapsMs: [], delivery: [],
    positionSeconds: 0, bufferedSeconds: 0, bufferedSegments: 0,
};
const CACHE_TTL_MS = 60_000;
const CACHE_BYTES = 8 * 1024 * 1024;
const QWEN_CACHE_TTL_MS = 120_000;
const STARTUP_BUFFER_SECONDS = 18;
const MIN_STARTUP_BUFFER_SECONDS = 6;
const STARTUP_FETCH_MARGIN = 1.5;
const STARTUP_HANDOFF_SECONDS = 0.5;
// 오래된 첫 합성의 소요 시간으로 현재의 버퍼 목표를 계산하지 않는다.
const RECENT_SYNTHESIS_MS = 10_000;
const PREPARED_FIRST_FETCH_MARGIN = 2;
const PREPARED_FIRST_HANDOFF_SECONDS = 1;
const PLAYBACK_BUFFER_SECONDS = 40;
// 연속 캐시 구간 뒤의 첫 미저장 음성에 워커 기동 시간을 준다. Qwen 캐시 수명 120초보다 짧게 둔다.
const CACHED_PREFIX_SECONDS = 90;
const MAX_BUFFER_PARTS = 16;
// 35초 PCM 상한에 여유를 남긴다. 본문 길이로 경계를 정하고 입력 상한에는 줄바꿈도 포함한다.
const BATCH_TARGET_CHARS = 90;
const OPENING_TARGET_CHARS = 45;
const NEXT_BATCH_TARGET_CHARS = 100;
const BATCH_MAX_CHARS = 125;
const BATCH_MAX_SENTENCES = 8;
const MAX_FIRST_PART_BYTES = 1200;
const READ_AHEAD_UNAVAILABLE = "NOVEL_AUDIO_READ_AHEAD_UNAVAILABLE";
type Position = { index: number; part: number };
type TimelinePart = Position & { start: number; duration: number; partCount: number };

function audioKey(segment: NovelSegment, language: NovelLanguage, part: number) {
    return JSON.stringify([segment.id, language, language === "ja" ? segment.plainJa : novelTranslation(segment, language), part]);
}

// 선행 조각이 맞지 않아 합성을 제출하지 않은 응답만 일반 경로로 보낸다.
function canRetryReadAhead(error: unknown) {
    return error instanceof Error && error.message === READ_AHEAD_UNAVAILABLE;
}

/** 서버에서 재생 길이를 함께 제공하는 Qwen Opus만 시간 기준 버퍼를 사용한다. */
function bufferedDuration(audio: NovelAudioPart): number | undefined {
    const { durationSeconds } = audio;
    if (audio.blob.type !== "audio/ogg" || !audio.audioPolicyVersion?.startsWith("qwen-prepared-")
        || durationSeconds === undefined || !Number.isFinite(durationSeconds) || durationSeconds <= 0) return undefined;
    return durationSeconds;
}

// 서버의 문장 수·개행 포함 글자 수 상한을 지키고 목표와의 거리가 같으면 짧은 경계를 택한다.
function batchRange(lengths: number[], start: number, target: number) {
    let size = 0;
    let end = start;
    while (end < lengths.length && end - start < BATCH_MAX_SENTENCES) {
        const candidate = size + lengths[end];
        if (candidate + end - start > BATCH_MAX_CHARS
            || (end > start && Math.abs(candidate - target) >= target - size)) break;
        size = candidate;
        end++;
        if (size >= target) break;
    }
    return { end, size };
}

// 두 묶음의 본문 길이만 미리 비교한다. 이번 요청에는 첫 번째 묶음의 문장만 넣는다.
function readAheadEnd(lengths: number[]) {
    const full = batchRange(lengths, 0, NEXT_BATCH_TARGET_CHARS);
    const compact = batchRange(lengths, 0, BATCH_TARGET_CHARS);
    if (full.end === lengths.length || compact.end < 2 || compact.end === full.end) return full.end;

    // 다음 묶음까지 읽는 범위를 줄이지 않으면서 더 짧은 쪽이 길어질 때만 경계를 당긴다.
    const next = batchRange(lengths, full.end, NEXT_BATCH_TARGET_CHARS);
    const shifted = batchRange(lengths, compact.end, NEXT_BATCH_TARGET_CHARS);
    if (shifted.end >= next.end && Math.min(compact.size, shifted.size) > Math.min(full.size, next.size)) {
        return compact.end;
    }
    return full.end;
}

export class NovelPlayback {
    private generation = 0;
    private audio: HTMLAudioElement | null = null;
    private url: string | null = null;
    private queue: NovelSegment[] = [];
    private language: NovelLanguage = "ko";
    private index = 0;
    private part = 0;
    private rate = 1;
    private started = 0;
    private endedAt: number | null = null;
    private intent = false;
    private awaitingMore = false;
    private offset = 0;
    private timeline: TimelinePart[] = [];
    private timelineParts = new Map<string, TimelinePart>();
    private identity = "";
    private lookaheadAttempted: string | null = null;
    private buffering: Promise<void> | null = null;
    private openingPart?: string;
    private openingFollowUpKey?: string;
    // 한 번의 재생 큐에만 유효하다. 개별 R2 조회에는 이 경계가 다시 오지 않는다.
    private batchEnds = new Map<number, number>();
    private nextBatchKey?: string;
    private state = { ...initialPlayback };
    private cache = new Map<string, { value: NovelAudioPart; receivedAt: number; expires: number }>();
    private pending = new Map<string, {
        controller: AbortController;
        promise: Promise<NovelAudioPart>;
        conditional: boolean;
        firstBatchFollower?: string;
        batchSize?: number;
        followUpKey?: string;
    }>();
    private failedLookahead = new Map<string, { code: string; groupLead?: string }>();
    // 플레이어는 회차·버전·보이스별로 생성된다. 문장과 part마다 마지막으로 보낸 키를 유지한다.
    private retryAttempts = new Map<string, number>();

    constructor(private dependencies: Dependencies) { }

    private emit(change: Partial<PlaybackState>) {
        this.state = { ...this.state, ...change };
        this.dependencies.onChange({ ...this.state, gapsMs: [...this.state.gapsMs] });
    }

    private key(position: Position) {
        const segment = this.queue[position.index];
        return audioKey(segment, this.language, position.part);
    }

    private releaseMedia() {
        // 늦은 DOM 이벤트를 먼저 분리한다. 캐시에는 Blob만 보유하고 Object URL은 즉시 해제한다.
        if (this.audio) {
            this.audio.onplaying = null;
            this.audio.onpause = null;
            this.audio.onended = null;
            this.audio.onerror = null;
            this.audio.oncanplay = null;
            this.audio.ontimeupdate = null;
            this.audio.pause();
            this.audio.removeAttribute("src");
            this.audio.load();
            this.audio = null;
        }
        if (this.url) this.dependencies.revokeUrl(this.url);
        this.url = null;
    }

    private abortPending(except?: string) {
        this.buffering = null;
        this.nextBatchKey = undefined;
        this.openingFollowUpKey = undefined;
        for (const [key, value] of this.pending) {
            if (key === except) continue;

            value.controller.abort();
            this.pending.delete(key);
        }
    }

    /** 정지·로그아웃·이동은 진행 중인 선합성까지 중단한다. */
    stop() {
        this.reset();
    }

    /** 창을 닫으면 재생과 선읽기를 멈추고, 이미 요청한 첫 조각만 같은 위치에서 다시 열 때 공유한다. */
    closeReader() {
        this.reset(this.openingPart);
    }

    // 유지할 조각을 제외한 요청과 미디어를 폐기하고 늦은 이벤트가 새 재생에 반영되지 않게 한다.
    private reset(sharedCurrentPart?: string) {
        this.intent = false;
        this.generation += 1;
        if (this.openingPart !== sharedCurrentPart) this.openingPart = undefined;
        this.abortPending(sharedCurrentPart);
        this.releaseMedia();
        this.queue = [];
        this.batchEnds.clear();
        this.awaitingMore = false;
        this.identity = "";
        this.endedAt = null;
        this.failedLookahead.clear();
        this.offset = 0;
        this.timeline = [];
        this.timelineParts.clear();
        this.emit({ ...initialPlayback });
    }

    dispose() {
        this.stop();
        this.cache.clear();
        this.retryAttempts.clear();
    }

    /** 재생 창을 열 때만 첫 조각을 준비하고, 재생 시작 시 같은 응답을 공유한다. */
    prepareFirst(segment: NovelSegment, language: NovelLanguage) {
        if (this.intent) return;

        // 위치가 바뀌면 이전 위치의 준비를 끝낸다. 같은 위치의 요청은 진행 중인지부터 확인한다.
        const key = audioKey(segment, language, 0);
        if (this.openingPart !== key) this.abortPending(key);
        this.openingPart = key;

        // 선합성 오류는 재생 상태를 바꾸지 않는다. 실제 재생 요청이 평소의 오류 처리를 맡는다.
        void this.obtainPart(segment, language, 0).catch(() => undefined);
    }

    start(queue: NovelSegment[], language: NovelLanguage, awaitingMore = false) {
        const identity = JSON.stringify([language, queue.map(item => [item.id, item.plainJa, language === "ja" ? null : novelTranslation(item, language)])]);
        // 동일 재생 의사의 연타는 현재 준비/재생을 공유한다. 새 범위나 언어만 세대를 교체한다.
        if (identity === this.identity && ["loading", "playing", "paused", "waiting"].includes(this.state.status)) {
            this.awaitingMore = awaitingMore;
            if (this.state.status === "paused") void this.resume();
            return;
        }
        // 새 범위도 같은 현재 part부터 시작하면 대기 중 합성을 공유한다. 과거 큐의 재생은 세대로 차단한다.
        const sharedCurrentPart = queue[0] ? audioKey(queue[0], language, 0) : undefined;
        const openingInFlight = this.dependencies.allowOpeningLookahead === true && language === "ja"
            && sharedCurrentPart !== undefined && sharedCurrentPart === this.openingPart
            && this.pending.has(sharedCurrentPart);
        this.reset(sharedCurrentPart);
        this.queue = queue;
        this.awaitingMore = awaitingMore;
        this.identity = identity;
        this.language = language;
        this.index = 0;
        this.part = 0;
        this.started = this.dependencies.now();
        this.intent = true;
        void this.load(undefined, openingInFlight);
    }

    appendReady(queue: NovelSegment[], language: NovelLanguage, awaitingMore: boolean) {
        if (!this.identity || language !== this.language || queue.length < this.queue.length) return;
        // 기존 합성의 텍스트 hash/ID가 바뀌면 재생을 중단한다. 새 문장은 명시한 연속 읽기 의사에만 붙인다.
        if (this.queue.some((item, index) => item.id !== queue[index].id
            || item.plainJa !== queue[index].plainJa || (language !== "ja" && novelTranslation(item, language) !== novelTranslation(queue[index], language)))) {
            this.stop();
            return;
        }

        this.queue = queue;
        this.awaitingMore = awaitingMore;
        if (this.state.count !== queue.length) this.emit({ count: queue.length });
        if (this.state.status === "waiting" && this.intent) void this.load();
    }

    setRate(rate: number) {
        this.rate = Number.isFinite(rate) ? Math.max(0.5, Math.min(2, rate)) : 1;
        if (this.audio) this.audio.playbackRate = this.rate;
    }

    /** 준비 중 일시정지는 첫 미디어를 폐기해 재개할 때도 시작 버퍼를 확보하게 한다. */
    pause() {
        if ((!this.queue.length && this.state.status !== "waiting") || this.state.status === "ended") return;

        this.intent = false;
        this.abortPending();
        this.lookaheadAttempted = null;
        if (this.state.status === "loading") {
            this.generation += 1;
            this.releaseMedia();
        } else if (this.audio) this.audio.pause();
        else this.generation += 1;
        this.emit({ status: "paused", segmentId: null });
    }

    /** 일시정지 지점에서 재생하며, 끝까지 읽었으면 같은 회차를 처음부터 재생한다. */
    async resume() {
        if (this.state.status === "ended") this.seek(0);
        if (this.state.status !== "paused") return;

        this.intent = true;
        if (!this.audio) { await this.load(); return; }

        const generation = this.generation;
        try {
            await this.audio.play();
        } catch {
            if (generation === this.generation) this.fail("PLAYBACK_BLOCKED");
        }
    }

    skip(delta: number) {
        const index = this.index + delta;
        if (index < 0 || index >= this.queue.length) return;

        this.index = index;
        this.part = 0;
        this.offset = 0;
        this.endedAt = null;
        if (this.intent) void this.load();
        else {
            this.generation += 1;
            this.abortPending();
            this.releaseMedia();
            this.emit({ index, segmentId: null });
        }
    }

    /** 생성된 연속 구간으로 이동한다. 일시정지 중에는 새로운 오디오 요청을 보내지 않는다. */
    seek(seconds: number) {
        if (!Number.isFinite(seconds) || this.timeline.length === 0) return;

        const target = Math.max(0, Math.min(seconds, this.state.bufferedSeconds));
        const part = this.timeline.find(item => target < item.start + item.duration) ?? this.timeline.at(-1);
        if (!part) return;

        const offset = Math.min(target - part.start, Math.max(0, part.duration - 0.01));

        // 같은 미디어에서는 URL이나 재생 의사를 교체하지 않고 재생 시각만 바꾼다.
        if (this.audio && this.state.status !== "loading" && this.index === part.index && this.part === part.part) {
            this.audio.currentTime = offset;
            this.emit({ positionSeconds: part.start + offset });
            return;
        }

        // 멀리 이동할 때는 이전 요청과 DOM 이벤트를 무효화하고 목표 위치만 남긴다.
        this.index = part.index;
        this.part = part.part;
        this.offset = offset;
        this.endedAt = null;
        this.emit({ positionSeconds: part.start + offset });
        if (this.intent) {
            void this.load();
        } else {
            this.generation += 1;
            this.abortPending();
            this.releaseMedia();
            this.emit({ status: "paused", index: this.index, segmentId: null });
        }
    }

    /** 이미 생성된 구간 안에서 현재 위치를 기준으로 이동한다. */
    seekBy(seconds: number) {
        this.seek(this.state.positionSeconds + seconds);
    }

    // 실제 지속 시간을 아는 연속 조각의 메타데이터만 쌓고 오디오 바이트의 기존 용량 제한은 유지한다.
    private rememberPart(position: Position, duration: number | null | undefined, partCount: number) {
        const id = `${position.index}:${position.part}`;
        const known = this.timelineParts.get(id);
        if (known || duration == null || !Number.isFinite(duration) || duration <= 0) return known;

        const last = this.timeline.at(-1);
        const expected = !last ? { index: 0, part: 0 } : last.part + 1 < last.partCount
            ? { index: last.index, part: last.part + 1 } : { index: last.index + 1, part: 0 };
        if (position.index !== expected.index || position.part !== expected.part) return undefined;

        const start = last ? last.start + last.duration : 0;
        const entry = { ...position, start, duration, partCount };
        this.timeline.push(entry);
        this.timelineParts.set(id, entry);
        const completedSegments = position.part + 1 === partCount ? position.index + 1 : position.index;
        this.emit({ bufferedSeconds: start + duration, bufferedSegments: completedSegments });
        return entry;
    }

    /** 사용자가 다시 시도할 때만 해당 원문 조각의 종료된 합성을 새 키로 요청한다. */
    retry() {
        if (this.state.status !== "error" || !this.queue[this.index]) return;

        // 첫 재생 전 실패라면 이번 클릭부터 다시 측정한다. 이미 재생한 회차의 시작 기록은 유지한다.
        if (this.state.firstAudioPlayingMs === null) {
            this.started = this.dependencies.now();
            this.state = { ...this.state, ...initialAudioMetrics };
        }

        // 네트워크·저장소 오류는 이전 합성이 살아 있을 수 있으므로 같은 시도 번호로 조회한다.
        const key = this.key({ index: this.index, part: this.part });
        const terminal = this.state.error === "NOVEL_SHARED_TTS_JOB_TERMINAL"
            || this.state.error === "NOVEL_SHARED_TTS_DEADLINE";
        let dependentKey: string | undefined;
        if (this.language === "ja" && terminal) {
            const attempt = this.retryAttempts.get(key) ?? 0;
            // 최초 묶음의 바로 다음 조건부 문장까지 같은 종료 응답을 받은 경우만 복구 대상으로 둔다.
            const next = this.queue[this.index + 1];
            if (attempt === 0 && next && this.part === 0) {
                const nextKey = audioKey(next, this.language, 0);
                const failure = this.failedLookahead.get(nextKey);
                if (failure?.groupLead === key && failure.code === this.state.error
                    && !this.retryAttempts.has(nextKey)) dependentKey = nextKey;
            }
            if (attempt < 31) this.retryAttempts.set(key, attempt + 1);
        }

        // 선행 준비에 실패한 경우에도 현재 위치만 다시 열고 연타는 loading 상태에서 차단한다.
        this.failedLookahead.delete(key);
        this.intent = true;
        void this.load(undefined, false, dependentKey);
    }

    private fail(error: string) {
        this.intent = false;
        this.abortPending();
        this.emit({ status: "error", segmentId: null, error });
    }

    private cached(key: string) {
        const item = this.cache.get(key);
        if (!item) return undefined;
        if (item.expires <= this.dependencies.now()) {
            this.cache.delete(key);
            return undefined;
        }
        return item.value;
    }

    // 합성할 본문은 서버가 결정한다. 재생 의사가 있는 연속 원문에서 목표 길이에 가장 가까운 경계까지만 제안한다.
    private batchFollowers(position: Position, afterSegmentId?: string): string[] | undefined {
        if (this.dependencies.synthesisMode !== "batch" || !this.intent
            || !this.dependencies.allowContinuousLookahead || this.language !== "ja"
            || this.batchEnds.has(position.index)
            || position.part !== 0 || this.retryAttempts.has(this.key(position))) return;

        // 재생 중인 선행 요청만 다음 경계까지 비교한다. 첫 묶음의 축소 여부는 후보를 모두 확인한 뒤 결정한다.
        const ahead = Boolean(afterSegmentId && (this.state.status === "playing"
            || (this.dependencies.allowBatchOverlap && this.queue[position.index - 1]?.id !== afterSegmentId)));
        const first = this.queue[position.index];
        const lengths = [Array.from(first.plainJa.trim()).length];
        if (lengths[0] >= (ahead ? NEXT_BATCH_TARGET_CHARS : BATCH_TARGET_CHARS)
            || !/[\p{L}\p{N}]/u.test(first.plainJa)) return;

        // 건너뛴 문장이 앞에 섞이지 않도록 준비된 음성이나 실패·진행 중인 요청에서 멈춘다.
        const followers: string[] = [];
        const limit = ahead ? 2 * BATCH_MAX_SENTENCES : BATCH_MAX_SENTENCES;
        for (let offset = 1; offset < limit; offset++) {
            const next = this.queue[position.index + offset];
            if (!next || first.id === next.id || followers.includes(next.id)
                || !/[\p{L}\p{N}]/u.test(next.plainJa)) break;

            const key = audioKey(next, this.language, 0);
            if (this.cached(key) || this.pending.has(key) || this.failedLookahead.has(key)
                || this.retryAttempts.has(key)) break;

            const length = Array.from(next.plainJa.trim()).length;
            if (!length || length > BATCH_MAX_CHARS) break;
            lengths.push(length);
            followers.push(next.id);
        }

        // 두 번째 구간은 요청하거나 예약하지 않고 실제 재생 시점에 다시 판단한다.
        const end = ahead ? readAheadEnd(lengths) : batchRange(lengths, 0, BATCH_TARGET_CHARS).end;
        // Qwen 첫 묶음이 네 문장 이상일 때만 짧게 연다. 대사가 짧으면 최소 분량까지 포함한다.
        // 제안이 짧아져도 시작 버퍼 기준은 유지하고, 다음 선행 요청은 기존 한 묶음으로 제한한다.
        if (position.index === 0 && !afterSegmentId && end >= 4
            && this.dependencies.allowBatchOverlap && this.dependencies.deferColdOpeningFollowUp) {
            let chars = lengths[0];
            for (let i = 1; i < end - 1; i++) {
                chars += lengths[i];
                if (chars >= OPENING_TARGET_CHARS) return followers.slice(0, i);
            }
        }
        return end > 1 ? followers.slice(0, end - 1) : undefined;
    }

    // 재생 위치가 있는 요청과 창 열기 요청에 같은 Blob 캐시와 진행 중 응답을 제공한다.
    private obtainPart(
        segment: NovelSegment,
        language: NovelLanguage,
        part: number,
        bufferMs?: number,
        afterSegmentId?: string,
        position?: Position,
    ): Promise<NovelAudioPart> {
        const key = audioKey(segment, language, part);
        const cached = this.cached(key);
        if (cached) return Promise.resolve(cached);

        const pending = this.pending.get(key);
        if (pending) return pending.promise;

        const controller = new AbortController();
        const batch = position && this.batchFollowers(position, afterSegmentId);
        const promise = this.dependencies.fetchAudio(
            segment.id, language, part, controller.signal, bufferMs, afterSegmentId, this.retryAttempts.get(key),
            batch, (stage) => {
                // 다음 묶음의 선행 조회와 중단된 요청은 현재 문장의 대기 표시를 바꾸지 않는다.
                if (controller.signal.aborted || !this.intent || this.state.status !== "loading"
                    || this.queue[this.index]?.id !== segment.id || this.part !== part || this.language !== language) return;
                this.emit({ audioWait: stage });
            },
        ).then(value => {
            if (controller.signal.aborted) throw new DOMException("Cancelled", "AbortError");
            // 권한/회차/revision/정책 수명은 hook 인스턴스가 소유한다. 메모리는 TTL/개수/바이트 모두 제한한다.
            if (value.blob.size <= CACHE_BYTES) {
                const ttl = bufferedDuration(value) === undefined ? CACHE_TTL_MS : QWEN_CACHE_TTL_MS;
                const receivedAt = this.dependencies.now();
                this.cache.set(key, { value, receivedAt, expires: receivedAt + ttl });
                let bytes = [...this.cache.values()].reduce((sum, item) => sum + item.value.blob.size, 0);
                for (const [oldKey, item] of this.cache) {
                    if (this.cache.size <= 32 && bytes <= CACHE_BYTES) break;

                    this.cache.delete(oldKey);
                    bytes -= item.value.blob.size;
                }
            }
            return value;
        }).finally(() => {
            if (this.pending.get(key)?.controller === controller) this.pending.delete(key);
        });
        this.pending.set(key, {
            controller, promise, conditional: afterSegmentId !== undefined,
            firstBatchFollower: batch?.[0], batchSize: batch && batch.length + 1,
        });
        return promise;
    }

    /** 같은 슬롯의 요청을 공유하며, 선로딩에서 계산한 현재 버퍼를 함께 전달한다. */
    private obtain(position: Position, bufferMs?: number): Promise<NovelAudioPart> {
        return this.obtainPart(this.queue[position.index], this.language, position.part, bufferMs, undefined, position);
    }

    private nextPosition(position: Position, partCount: number): Position | null {
        if (position.part + 1 < partCount) return { index: position.index, part: position.part + 1 };
        return position.index + 1 < this.queue.length ? { index: position.index + 1, part: 0 } : null;
    }

    // 서버가 확정한 구간만 기록한다. 저장 음성과 함께 들어온 기존 경계는 추정치로 늘리지 않는다.
    private rememberBatch(position: Position, clip: NovelAudioPart) {
        const { batchSize: size, batchPosition: order } = clip;
        if (this.dependencies.synthesisMode !== "batch" || !this.dependencies.allowContinuousLookahead
            || this.language !== "ja" || position.part !== 0 || clip.partCount !== 1
            || bufferedDuration(clip) === undefined || clip.cacheHit === true
            || size === undefined || order === undefined || !Number.isInteger(size) || !Number.isInteger(order)
            || size < 2 || size > BATCH_MAX_SENTENCES || order < 1 || order > size) return;

        // 문장 이동 후 큐가 묶음 중간에서 시작할 수 있다. 다른 묶음과 겹치는 정보는 사용하지 않는다.
        const first = Math.max(0, position.index - order + 1);
        const end = position.index + size - order;
        if (end >= this.queue.length) return;
        for (let i = first; i <= end; i++) {
            const known = this.batchEnds.get(i);
            if (known !== undefined && known !== end) return;
        }
        for (let i = first; i <= end; i++) this.batchEnds.set(i, end);
    }

    // 실제로 재생 차례가 된 묶음만 선두 ID로 다음 경계를 예약한다. 아직 선읽기 중인 묶음은 연쇄 예약하지 않는다.
    private overlapAtBoundary(position: Position) {
        if (!this.dependencies.allowBatchOverlap || !this.intent || this.language !== "ja"
            || position.part !== 0 || this.pending.size !== 1) return false;

        const lead = this.pending.get(this.key(position));
        if (!lead?.batchSize || lead.followUpKey || lead.controller.signal.aborted) return false;

        // 추정한 마지막 문장은 권한 근거가 아니다. 서버가 실제로 묶은 범위와 다르면 재생 이벤트에서 다시 판단한다.
        const end = position.index + lead.batchSize - 1;
        return this.requestNextBatch(position, end, 0, this.queue[position.index].id);
    }

    // 재생 이벤트에서는 응답으로 확정된 다음 경계만 사용한다.
    private prepareNextBatch(position: Position, remainingMs: number) {
        const end = this.batchEnds.get(position.index);
        if (end === undefined || !this.intent || this.state.status !== "playing" || this.pending.size >= 2) return;

        this.requestNextBatch(position, end, remainingMs, this.queue[end].id);

        // 마지막 문장 재생 중 다음 긴 단건이 아직 준비 중이면, 인코딩과 직후 묶음의 대기를 겹친다.
        // 선행 단건이 실제로 접수됐는지와 합성 시작 권한은 기존 서버의 직전 문장 검사로 판단한다.
        if (position.index === end && remainingMs <= MIN_STARTUP_BUFFER_SECONDS * 1000
            && this.dependencies.allowBatchOverlap && this.pending.size === 1 && this.queue[end + 1]) {
            const single = { index: end + 1, part: 0 };
            const key = this.key(single);
            const lead = this.pending.get(key);
            if (key === this.nextBatchKey && lead?.conditional && !lead.batchSize
                && !lead.controller.signal.aborted && !this.retryAttempts.has(key)
                && Array.from(this.queue[end + 1].plainJa.trim()).length >= BATCH_TARGET_CHARS) {
                this.prepareFollowUp(single, false, remainingMs, true);
            }
        }
    }

    // 다음 묶음의 선두 한 건만 요청하며 완료 응답으로 재생을 시작하지 않는다.
    private requestNextBatch(position: Position, end: number, remainingMs: number, anchor: string) {
        const next = this.queue[end + 1];
        if (!next || new TextEncoder().encode(next.plainJa).length > MAX_FIRST_PART_BYTES) return false;
        const key = audioKey(next, this.language, 0);
        if (this.nextBatchKey === key || this.pending.has(key) || this.cached(key)
            || this.failedLookahead.has(key) || this.retryAttempts.has(key)) return false;
        for (let i = position.index + 1; i <= end; i++) {
            if (this.failedLookahead.has(this.key({ index: i, part: 0 }))) return false;
        }

        // 서버가 이전 묶음의 마지막 문장을 확인한다. 남은 슬롯은 현재 묶음의 순차 조회에 쓴다.
        this.nextBatchKey = key;
        const request = this.obtainPart(next, this.language, 0, remainingMs, anchor, {
            index: end + 1, part: 0,
        });
        const signal = this.pending.get(key)?.controller.signal;
        void request.catch(error => {
            // 선두 기준 예약이 거절된 경우에만 실제 재생 시 확정된 경계로 돌아간다.
            if (!this.intent || signal?.aborted) return;
            if (canRetryReadAhead(error)) {
                if (anchor !== this.queue[end]?.id && this.nextBatchKey === key) this.nextBatchKey = undefined;
                return;
            }
            this.failedLookahead.set(key, { code: error instanceof Error ? error.message : "LOOKAHEAD_FAILED" });
        });
        return true;
    }

    // 앞 구간과 바로 다음 구간만 겹친다. 서버가 같은 원문·사용자와 선행 합성의 진행 상태를 확인한다.
    private prepareFollowUp(
        position: Position, opening: boolean, remainingMs: number, waitingOnSingle = false,
    ) {
        if (!this.intent || this.language !== "ja" || position.part !== 0 || this.pending.size !== 1) return;

        // 확정 경계 너머에서는 마지막 문장 재생 중 확인한 단건 대기만 허용한다.
        const end = this.batchEnds.get(this.index);
        if (end !== undefined && position.index >= end && !waitingOnSingle) return;

        const leadKey = this.key(position);
        const lead = this.pending.get(leadKey);
        const next = this.queue[position.index + 1];
        if (!lead || lead.followUpKey || !next) return;

        // 긴 문장은 part 수를 받기 전에는 앞지르지 않는다. 조건 거절도 같은 선행 요청 안에서는 반복하지 않는다.
        const first = this.queue[position.index];
        if (new TextEncoder().encode(first.plainJa).length > MAX_FIRST_PART_BYTES) return;
        const key = audioKey(next, this.language, 0);
        if (this.cached(key) || this.failedLookahead.has(key)) return;

        lead.followUpKey = key;
        if (opening) this.openingFollowUpKey = key;
        const preparation = this.obtainPart(next, this.language, 0, remainingMs, first.id, {
            index: position.index + 1, part: 0,
        });
        const signal = this.pending.get(key)?.controller.signal;
        void preparation.catch(error => {
            // 자연 재생으로 generation이 바뀌어도 같은 대기는 유지한다. 명시적인 이동과 정지는 신호로 구별한다.
            if (!this.intent || signal?.aborted) return;

            if (this.openingFollowUpKey === key) this.openingFollowUpKey = undefined;
            if (!canRetryReadAhead(error)) {
                // 실제로 보낸 묶음 후보에 포함된 후속만 연결한다. 단순 인접 요청은 독립 실패로 남긴다.
                this.failedLookahead.set(key, {
                    code: error instanceof Error ? error.message : "LOOKAHEAD_FAILED",
                    groupLead: lead.firstBatchFollower === next.id ? leadKey : undefined,
                });
            }
        });
    }

    // 선행 합성이 실패했을 때 진행 중인 후속 대기만 취소한다. 앞에서 받은 정상 음성은 계속 재생한다.
    private cancelFollowUp(key?: string) {
        if (!key) return;
        const follower = this.pending.get(key);
        if (!follower?.conditional) return;

        follower.controller.abort();
        this.pending.delete(key);
    }

    // 길이 기반 버퍼를 사용하지 않는 음성은 재생 중 바로 다음 조각 하나만 준비한다.
    private prepareNext(partCount: number) {
        if (!this.intent || this.state.status !== "playing" || this.queue.length <= 1) return;

        const next = this.nextPosition({ index: this.index, part: this.part }, partCount);
        if (!next) return;

        // 같은 조각의 재생 이벤트나 일시정지·재개로 실패한 합성을 다시 요청하지 않는다.
        const key = this.key(next);
        if (this.lookaheadAttempted === key || this.failedLookahead.has(key)) return;

        this.lookaheadAttempted = key;
        const generation = this.generation;
        const preparation = this.obtain(next);
        const signal = this.pending.get(key)?.controller.signal;
        void preparation.then(value => {
            if (generation === this.generation && this.intent && !signal?.aborted) {
                this.rememberPart(next, value.durationSeconds, value.partCount);
            }
        }).catch(error => {
            // 준비 실패를 도달 시 자동 재전송하지 않는다. 현재 재생 뒤 오류를 표시하고 사용자가 재시도한다.
            if (generation === this.generation && this.intent && !signal?.aborted
                && !(error instanceof DOMException && error.name === "AbortError")) {
                this.failedLookahead.set(key, { code: error instanceof Error ? error.message : "LOOKAHEAD_FAILED" });
            }
        });
    }

    // 최근 실제 합성의 요청 시간을 바탕으로 첫 조각만으로 다음 응답을 기다릴 수 있는지 판단한다.
    private initialBufferTarget(position: Position, first: NovelAudioPart, next: Position) {
        const receivedAt = this.cache.get(this.key(position))?.receivedAt;
        const transport = first.transport;

        // 새 묶음의 뒤 문장은 이미 같은 합성에 접수됐다. 첫 기동 시간을 뒤 문장마다 더하지 않는다.
        if (first.freshSynthesis === true && first.cacheHit === false && first.batchPosition === 1
            && (this.batchEnds.get(position.index) ?? -1) >= next.index
            && receivedAt !== undefined && this.dependencies.now() - receivedAt < RECENT_SYNTHESIS_MS) {
            return MIN_STARTUP_BUFFER_SECONDS;
        }

        // 캐시 응답, 오래된 합성, 분할 조각은 다음 생성 시간의 근거로 쓰지 않는다.
        if (this.language !== "ja" || first.partCount !== 1 || position.part !== 0
            || first.freshSynthesis !== true || first.cacheHit !== false || !transport || receivedAt === undefined
            || this.dependencies.now() - receivedAt >= RECENT_SYNTHESIS_MS) return STARTUP_BUFFER_SECONDS;

        const fetchSeconds = (transport.requestToHeadersMs + transport.bodyReadMs) / 1000;
        const sourceLength = this.queue[position.index].plainJa.trim().length;
        const nextLength = this.queue[next.index].plainJa.trim().length;
        if (!Number.isFinite(fetchSeconds) || fetchSeconds <= 0 || !sourceLength) return STARTUP_BUFFER_SECONDS;

        // 다음 원문이 더 길면 준비 시간도 늘려 잡는다. 브라우저 전달을 포함한 실측에 여유를 더한다.
        const lengthRatio = Math.max(1, nextLength / sourceLength);
        const estimate = fetchSeconds * lengthRatio * PREPARED_FIRST_FETCH_MARGIN + PREPARED_FIRST_HANDOFF_SECONDS;
        return Math.min(STARTUP_BUFFER_SECONDS, Math.max(MIN_STARTUP_BUFFER_SECONDS, estimate));
    }

    // 현재 위치부터 연속된 음성만 누적한다. 대기 중 재생이 진행되면 남은 분량을 다시 계산한다.
    private async fillBuffer(
        position: Position,
        first: NovelAudioPart,
        offset: () => number,
        active: () => boolean,
        startup = false,
    ) {
        let duration = bufferedDuration(first);
        if (duration === undefined) return;

        let next = this.nextPosition(position, first.partCount);
        // 첫 조각이 조건을 충족할 때만 즉시 시작한다. 다음 조각부터는 실제 도착 시간을 기준으로 다시 판단한다.
        if (startup && next && (duration - offset()) / this.rate >= this.initialBufferTarget(position, first, next)) return;

        let targetSeconds = startup ? STARTUP_BUFFER_SECONDS : PLAYBACK_BUFFER_SECONDS;
        // 재생 중인 원문 묶음 경로에서만 저장 음성을 더 확인한다. 창 열기와 시작 버퍼는 늘리지 않는다.
        let cachedPrefix = !startup && this.state.status === "playing" && this.language === "ja"
            && this.dependencies.synthesisMode === "batch" && this.dependencies.allowBatchOverlap
            && this.dependencies.allowContinuousLookahead
            && first.cacheHit === true && first.partCount === 1 && position.part === 0
            && !this.batchEnds.has(position.index);
        let slowestFetchSeconds = 0;
        const currentEnd = this.batchEnds.get(position.index);
        let nextEnd: number | undefined;

        // 응답 도착 순서와 무관하게 가장 가까운 미준비 조각부터 재생 시간에 반영한다.
        for (let parts = 1; next && parts < MAX_BUFFER_PARTS && active(); parts++) {
            // 기존 목표를 넘은 뒤에는 선행 요청을 겹치지 않는다. 첫 미스부터 일반 버퍼로 돌아간다.
            const remainingSeconds = (duration - offset()) / this.rate;
            if (remainingSeconds >= (cachedPrefix ? CACHED_PREFIX_SECONDS : targetSeconds)) return;

            // 시작 전에는 현재 묶음만 채운다. 재생 중에는 다음 선두의 실제 응답 범위까지로 제한한다.
            if (currentEnd !== undefined && next.index > currentEnd
                && (startup || next.index > (nextEnd ?? currentEnd + 1) || next.part !== 0)) return;
            if (nextEnd !== undefined && next.index > nextEnd) return;

            const key = this.key(next);
            if (this.failedLookahead.has(key)) return;

            let startedAt = startup && !this.cached(key) ? this.dependencies.now() : null;
            // 재생 속도를 반영한 남은 분량이 짧으면 공용 TTS가 이 구간을 먼저 처리할 수 있다.
            const remainingMs = Math.max(0, Math.floor((duration - offset()) * 1000 / this.rate));
            const nextPart = next;
            const pending = this.obtain(nextPart, remainingMs);
            let lead = this.pending.get(key);
            let signal = lead?.controller.signal;
            // 첫 버퍼가 차면 바로 재생할 수 있게 준비 도중에도 한 건을 겹친다.
            // 재생 중에는 목표에 가까워지면 남은 분량과 조각 수를 보고 단일 요청으로 돌아간다.
            if (lead && nextEnd === undefined && this.dependencies.allowContinuousLookahead && parts + 1 < MAX_BUFFER_PARTS
                && (startup || remainingMs + MIN_STARTUP_BUFFER_SECONDS * 1000 < targetSeconds * 1000)) {
                this.prepareFollowUp(nextPart, false, remainingMs);
            }

            try {
                const clip = await pending.catch(error => {
                    if (!lead?.conditional || !canRetryReadAhead(error) || !active() || signal?.aborted) throw error;

                    // 첫 조각을 받은 뒤 일반 요청으로 이어받는다. 서버가 합성하지 않은 거절 응답에만 적용한다.
                    startedAt = startup ? this.dependencies.now() : null;
                    const retry = this.obtain(nextPart, remainingMs);
                    lead = this.pending.get(key);
                    signal = lead?.controller.signal;
                    return retry;
                });
                if (!active() || signal?.aborted) return;

                this.rememberPart(next, clip.durationSeconds, clip.partCount);
                const clipDuration = bufferedDuration(clip);
                if (clipDuration === undefined) return;

                // 선두를 먼저 받아도 재생 위치는 바꾸지 않는다. 이미 저장된 앞 문장 뒤의 첫 묶음도 포함한다.
                this.rememberBatch(next, clip);
                cachedPrefix = cachedPrefix && clip.cacheHit === true && clip.partCount === 1
                    && next.part === 0 && !this.batchEnds.has(next.index);
                if (currentEnd === undefined || next.index > currentEnd) {
                    nextEnd ??= this.batchEnds.get(next.index);
                }

                // 첫 요청의 콜드 스타트와 캐시 응답을 제외하고, 방금 생성한 조각의 속도로 대기 분량을 조정한다.
                let fetchMs = startedAt === null ? null : this.dependencies.now() - startedAt;
                if (key === this.openingFollowUpKey) {
                    this.openingFollowUpKey = undefined;
                    // 먼저 접수한 조각에서는 Go가 앞 조각을 기다린 시간만 분리한다.
                    fetchMs = clip.transport && clip.predecessorWaitMs !== undefined
                        ? Math.max(0, clip.transport.requestToHeadersMs + clip.transport.bodyReadMs - clip.predecessorWaitMs)
                        : null;
                }
                if (startup && fetchMs !== null && clip.cacheHit === false) {
                    const fetchSeconds = fetchMs / 1000;
                    slowestFetchSeconds = Math.max(slowestFetchSeconds, fetchSeconds);
                    targetSeconds = Math.min(STARTUP_BUFFER_SECONDS, Math.max(
                        MIN_STARTUP_BUFFER_SECONDS,
                        slowestFetchSeconds * STARTUP_FETCH_MARGIN + STARTUP_HANDOFF_SECONDS,
                    ));
                }

                duration += clipDuration;
                next = this.nextPosition(next, clip.partCount);
            } catch (error) {
                // 실패한 합성이 현재 위치에 도달해도 자동 재요청하지 않는다. 사용자의 재시도가 필요하다.
                if (active() && !signal?.aborted && !(error instanceof DOMException && error.name === "AbortError")) {
                    this.cancelFollowUp(lead?.followUpKey);
                    if (currentEnd !== undefined && nextPart.index <= currentEnd) {
                        this.cancelFollowUp(this.nextBatchKey);
                    }
                    this.failedLookahead.set(key, { code: error instanceof Error ? error.message : "LOOKAHEAD_FAILED" });
                }
                return;
            }
        }
    }

    // 여러 미디어 이벤트가 와도 한 번에 한 버퍼 채우기만 실행한다.
    private refillBuffer(position: Position, clip: NovelAudioPart, audio: HTMLAudioElement) {
        if (bufferedDuration(clip) === undefined) {
            this.prepareNext(clip.partCount);
            return;
        }

        const active = () => this.intent && this.audio === audio && this.state.status === "playing";
        if (!active()) return;
        const remainingSeconds = Math.max(0, (clip.durationSeconds ?? 0) - audio.currentTime);
        this.prepareNextBatch(position, Math.floor(remainingSeconds * 1000 / this.rate));
        if (this.buffering) return;
        const task = this.fillBuffer(position, clip, () => audio.currentTime, active);
        this.buffering = task;
        void task.finally(() => {
            if (this.buffering === task) this.buffering = null;
        });
    }

    // 요청과 재생의 시차만 남긴다. 재사용·일시정지는 중복 집계하지 않고 긴 회차의 메모리를 제한한다.
    private recordDelivery(position: Position, part: NovelAudioPart, now: number) {
        const entries = this.state.delivery ?? [];
        const received = this.cache.get(this.key(position))?.receivedAt;
        if (this.language !== "ja" || !part.transport || bufferedDuration(part) === undefined
            || received === undefined || received < this.started || entries.length >= 256
            || entries.at(-1)?.[0] === position.index && entries.at(-1)?.[1] === position.part) return entries;

        // 브라우저는 시작 클릭 기준, 서버는 최종 요청 내부의 경과 시간이다. 미측정 값은 -1이다.
        const { requestToHeadersMs, bodyReadMs } = part.transport;
        const row = [position.index, position.part, received - this.started, now - this.started,
            requestToHeadersMs + bodyReadMs, part.delivery?.serverMs ?? -1,
            part.delivery?.beforeMs ?? -1, part.delivery?.doneMs ?? -1, part.delivery?.verified ? 1 : 0];
        return [...entries, row.map(Math.round)];
    }

    // 첫 미디어 디코드는 합성과 겹치되, 재생은 연속 버퍼를 충족한 뒤에만 시작한다.
    private async load(previous?: NovelAudioPart, openingInFlight = false, dependentKey?: string) {
        if (!this.intent) return;

        const generation = ++this.generation;
        this.releaseMedia();
        this.lookaheadAttempted = null;
        const segment = this.queue[this.index];
        if (!segment) {
            if (this.awaitingMore) {
                this.emit({ status: "waiting", segmentId: null });
                return;
            }

            this.intent = false;
            this.abortPending();
            this.emit({ status: "ended", segmentId: null });
            return;
        }

        const position = { index: this.index, part: this.part };
        const key = this.key(position);
        // 자연스럽게 다음으로 넘어갈 때는 같은 회차에서 이미 준비 중인 이후 조각을 유지한다.
        // 이전 미디어의 채우기 작업은 더 이상 재생을 주도하지 않는다. 요청 자체는 pending에서 이어받는다.
        if (previous) this.buffering = null;
        else this.abortPending(key);
        const localCacheHit = !!this.cached(key);
        this.emit({ status: "loading", segmentId: null, index: this.index, count: this.queue.length, error: null, audioWait: null });
        try {
            const lookaheadFailure = this.failedLookahead.get(key);
            if (lookaheadFailure) throw new Error(lookaheadFailure.code);

            // 재생 의사가 있는 원문에서만 인접 요청을 겹친다. 일반 버퍼 경로도 소진 시 바로 한 건만 준비한다.
            const pending = this.pending.get(key);
            const waitingForOriginal = previous && bufferedDuration(previous) !== undefined
                && this.language === "ja" && position.part === 0 && !localCacheHit
                && pending?.conditional === false;
            const first = this.obtain(position);

            // 다음 묶음을 기다리는 동안 별도 인접 요청까지 보내지 않는다. 단건의 첫 요청 보호는 유지한다.
            const overlapping = this.overlapAtBoundary(position);
            const deferFollowUp = this.dependencies.deferColdOpeningFollowUp && this.language === "ja"
                && !previous && !localCacheHit && this.state.firstAudioPlayingMs === null;
            if (!overlapping && !deferFollowUp && (openingInFlight || waitingForOriginal || this.dependencies.allowContinuousLookahead)) {
                this.prepareFollowUp(position, this.state.firstAudioPlayingMs === null, 0);
            }

            // 짧은 음성이 끝난 뒤 선행 확인 거절이 도착해도, 합성 미접수임이 확실할 때만 이어받는다.
            const result = await first.catch(error => {
                if (!previous || !pending?.conditional || !canRetryReadAhead(error)
                    || generation !== this.generation || !this.intent || pending.controller.signal.aborted) throw error;

                return this.obtain(position, 0);
            });
            if (generation !== this.generation || !this.intent) return;

            // 사용자가 재시도한 선두의 성공 이후에만 후속 오류를 지운다. 기존 시도 번호로 일반 버퍼가 이어받는다.
            if (dependentKey && result.partCount === 1 && !this.pending.has(dependentKey)
                && this.failedLookahead.get(dependentKey)?.groupLead === key) {
                this.failedLookahead.delete(dependentKey);
            }

            const responseAt = this.dependencies.now();
            if (this.state.audioWait) this.emit({ audioWait: null });
            if (this.state.firstAudioResponseMs === null) this.emit({
                firstAudioResponseMs: responseAt - this.started,
                firstAudioHeadersMs: localCacheHit ? null : result.transport?.requestToHeadersMs ?? null, firstAudioCacheHit: localCacheHit || result.cacheHit === true
            });
            this.rememberBatch(position, result);
            this.rememberPart(position, result.durationSeconds, result.partCount);

            // 첫 클립이 도착하면 나머지 합성을 기다리는 동안 브라우저가 Blob을 읽게 한다.
            const mediaStartedAt = this.dependencies.now();
            this.url = this.dependencies.createUrl(result.blob);
            const audio = this.dependencies.createAudio(this.url);
            this.audio = audio;
            audio.playbackRate = this.rate;
            const current = () => generation === this.generation;
            audio.oncanplay = () => {
                if (!current()) return;

                this.rememberPart(position, audio.duration, result.partCount);
                if (this.state.firstAudioPlayableMs !== null) return;
                // DOM Audio 생성부터 canplay까지 측정한다. 시작 버퍼 대기는 별도이며 두 구간은 겹칠 수 있다.
                const ready = this.dependencies.now();
                this.emit({ firstAudioPlayableMs: ready - this.started, firstAudioDecodeMs: ready - mediaStartedAt });
            };
            audio.onplaying = () => {
                if (!current() || !this.intent) { audio.pause(); return; }

                const now = this.dependencies.now();
                this.emit({
                    status: "playing", segmentId: segment.id, firstAudioPlayingMs: this.state.firstAudioPlayingMs ?? now - this.started,
                    delivery: this.recordDelivery(position, result, now),
                    gapsMs: this.endedAt === null ? this.state.gapsMs : [...this.state.gapsMs, now - this.endedAt]
                });
                this.endedAt = null;
                this.refillBuffer(position, result, audio);
            };
            audio.onpause = () => {
                if (!current() || !this.intent || audio.ended) return;

                this.intent = false;
                this.abortPending();
                this.emit({ status: "paused", segmentId: null });
            };
            audio.onerror = () => { if (current()) this.fail("AUDIO_DECODE_FAILED"); };
            audio.ontimeupdate = () => {
                if (!current()) return;

                const currentPart = this.rememberPart(position, audio.duration, result.partCount);
                if (currentPart) {
                    const seconds = currentPart.start + Math.min(currentPart.duration, audio.currentTime);
                    if (seconds !== this.state.positionSeconds) this.emit({ positionSeconds: seconds });
                }
                // 배속과 현재 위치가 바뀌어도 남은 실제 재생 시간에 맞춰 준비를 이어간다.
                this.refillBuffer(position, result, audio);
            };
            audio.onended = () => {
                if (!current() || !this.intent) return;

                const finished = this.rememberPart(position, audio.duration, result.partCount);
                if (finished) this.emit({ positionSeconds: finished.start + finished.duration });
                this.endedAt = this.dependencies.now();
                const next = this.nextPosition(position, result.partCount);
                this.index = next?.index ?? this.queue.length;
                this.part = next?.part ?? 0;
                void this.load(result);
            };
            // 다음 조각을 확보하기 전에는 오디오를 디코드만 한다. 탐색·닫기로 세대가 바뀌면 재생도 폐기한다.
            if (this.state.firstAudioPlayingMs === null && bufferedDuration(result) !== undefined) {
                const active = () => current() && this.intent;
                await this.fillBuffer(position, result, () => this.offset, active, true);
                if (!active()) return;

                this.emit({ firstAudioBufferMs: this.dependencies.now() - responseAt });
            }

            // 메타데이터 전 currentTime 설정은 미디어 기본 시작 위치로 보존된다.
            if (this.offset > 0) audio.currentTime = this.offset;
            this.offset = 0;
            await audio.play();
        } catch (error) {
            if (generation === this.generation && this.intent) {
                const code = error instanceof Error && /^[A-Z][A-Z0-9_]{3,80}$/.test(error.message)
                    ? error.message : "AUDIO_REQUEST_OR_PLAYBACK_FAILED";
                this.fail(code);
            }
        }
    }
}
