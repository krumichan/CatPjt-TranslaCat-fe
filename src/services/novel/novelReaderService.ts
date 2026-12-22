import { apiClient } from "@/lib/apiClient";
import { parseReaderSnapshot } from "@/features/novel/readerModel";
import type { NovelAudioPart, NovelAudioWait, NovelLanguage, NovelTransportTiming } from "@/types/novel/reader";
import type { NovelTargetLanguage, NovelVoice } from "@/features/novel/translationLanguage";

const REQUEST_TIMEOUT_MS = 90_000;
// 원문 합성 180초와 직전 묶음 대기·전달을 포함한다. 일반 API 기한은 그대로 둔다.
const ORIGINAL_PLAYBACK_MS = 210_000;
const MAX_IMMEDIATE_REPLIES = 6;
const IMMEDIATE_REPLY_MS = 1000;
const RECHECK_DELAY_MS = 150;
const SERVICE_RECONNECT_MS = [350, 900] as const;
const TRANSIENT_AUDIO_CODES = new Set([
    "NOVEL_HTTP_503", "GATEWAY_UNAVAILABLE", "NOVEL_SERVICE_UNAVAILABLE",
    "NOVEL_SHARED_TTS_UNAVAILABLE", "NOVEL_AUDIO_PREPARATION_BUSY", "NOVEL_DEPENDENCY_UNAVAILABLE",
]);

export class NovelRequestError extends Error {
    constructor(public code: string, public status: number, public retryable = false,
        public retryDenied = false) { super(code); }
}

// 한 번의 사용자 요청에 취소 신호와 기한을 묶는다. 진행 응답과 대기 시간도 같은 기한을 쓴다.
async function withRequestDeadline(
    signal: AbortSignal,
    run: (active: AbortSignal, started: number) => Promise<unknown>,
    timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<unknown> {
    signal.throwIfAborted();
    const started = performance.now();
    const request = new AbortController();
    const cancel = () => request.abort();
    signal.addEventListener("abort", cancel, { once: true });

    // 타이머와 화면 이벤트를 정상·실패·취소 경로에서 모두 해제한다.
    const timer = setTimeout(cancel, timeoutMs);
    try {
        return await run(request.signal, started);
    } finally {
        clearTimeout(timer);
        signal.removeEventListener("abort", cancel);
    }
}

/** 공개 BE 경계에서 소설 요청을 한 번 전송하고 본문 읽기까지 취소와 요청 기한을 적용한다. */
export async function novelRequest(path: string, signal: AbortSignal, body?: unknown, traceId?: string): Promise<unknown> {
    return withRequestDeadline(signal, (active, started) => sendRequest(path, active, started, body, traceId));
}

// 단일 HTTP 응답을 검사한다. 요청부터 최종 헤더까지는 이전 대기를 포함하고 BE 헤더는 최종 응답의 값이다.
async function sendRequest(
    path: string,
    signal: AbortSignal,
    started: number,
    body?: unknown,
    traceId?: string,
): Promise<unknown> {
    if (traceId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(traceId)) throw new Error("INVALID_TRACE_ID");

    // 인증이나 본문 읽기 중 취소되면 늦은 응답을 재생기로 넘기지 않는다.
    signal.throwIfAborted();
    const response = await apiClient(path, {
        signal,
        method: body ? "POST" : "GET",
        headers: traceId ? { "X-Novel-Trace-Id": traceId } : {},
        ...(body ? { body: JSON.stringify(body) } : {})
    });
    const headersAt = performance.now();
    const envelope = response.ok ? await response.json() : await response.json().catch(() => null);
    signal.throwIfAborted();
    if (!response.ok) {
        const code = typeof envelope?.body?.code === "string" ? envelope.body.code : `NOVEL_HTTP_${response.status}`;
        const retryable = envelope?.body?.retryable;
        throw new NovelRequestError(code, response.status, retryable === true, retryable === false);
    }

    // 원격 시계와 브라우저 시계를 서로 빼지 않고 각 응답에서 관측한 시간만 반환한다.
    const duration = (header: string) => {
        const value = response.headers.get(header);
        return value !== null && Number.isFinite(Number(value)) && Number(value) >= 0 ? Number(value) : undefined;
    };
    return envelope.body && typeof envelope.body === "object" ? {
        ...envelope.body, transport: {
            traceId, requestToHeadersMs: headersAt - started, bodyReadMs: performance.now() - headersAt,
            beDurationMs: duration("X-Novel-Be-Duration-Ms"), beAuthDispatchMs: duration("X-Novel-Be-Auth-Dispatch-Ms"),
            upstreamHeadersMs: duration("X-Novel-Upstream-Headers-Ms"), upstreamDurationMs: duration("X-Novel-Upstream-Duration-Ms"),
            beValidationMs: duration("X-Novel-Be-Validation-Ms"),
        }
    } : envelope.body;
}

const request = novelRequest;

// 측정값은 재생의 허용 여부나 대기 기한에 사용하지 않는다.
function elapsedMs(value: unknown) {
    return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
}

// 정지·이동·언어 전환과 전체 요청 만료 시 지연 타이머도 해제한다.
function waitForAudio(signal: AbortSignal, delayMs: number) {
    signal.throwIfAborted();
    return new Promise<void>((resolve, reject) => {
        const finish = () => {
            signal.removeEventListener("abort", abort);
            resolve();
        };
        const abort = () => {
            clearTimeout(timer);
            reject(signal.reason);
        };
        const timer = setTimeout(finish, delayMs);
        signal.addEventListener("abort", abort, { once: true });
    });
}

// 원문 낭독의 자동 재연결은 최초 시도에만 허용한다. 명시적 재시도나 종료·저장 오류는 제외한다.
function canReconnectAudio(body: Record<string, unknown>, traceId: string | undefined, error: NovelRequestError) {
    return error.status === 503 && !error.retryDenied && TRANSIENT_AUDIO_CODES.has(error.code)
        && body.language === "ja" && body.retryAttempt === 0
        && (body.voice === "qwen-prepared-01" || body.voice === "qwen-prepared-02")
        && Boolean(traceId || body.afterSegmentId || body.batchNextSegmentIds);
}

// 접수가 불확실한 통신 단절은 전파한다. 진행 응답과 일시적 서비스 오류만 같은 요청 기한 안에서 처리한다.
async function requestAudio(
    path: string,
    signal: AbortSignal,
    body: Record<string, unknown>,
    traceId?: string,
    onWait?: (stage: NovelAudioWait) => void,
) {
    const original = body.language === "ja" && body.retryAttempt !== undefined
        && (body.voice === "qwen-prepared-01" || body.voice === "qwen-prepared-02");
    const timeoutMs = original ? ORIGINAL_PLAYBACK_MS : REQUEST_TIMEOUT_MS;
    return withRequestDeadline(signal, async (active, started) => {
        let immediateReplies = 0;
        let queueRetries = 0;
        let reconnects = 0;
        while (true) {
            // 백그라운드 탭에서 타이머가 밀려도 기존 기한을 넘겨 새 요청을 보내지 않는다.
            active.throwIfAborted();
            const sent = performance.now();
            if (sent - started >= timeoutMs) throw new Error("NOVEL_SHARED_TTS_WAIT_LIMIT");

            try {
                const value = await sendRequest(path, active, started, body, traceId);
                if (performance.now() - started >= timeoutMs) throw new Error("NOVEL_SHARED_TTS_WAIT_LIMIT");
                return value;
            } catch (error) {
                signal.throwIfAborted();
                if (active.aborted) throw new Error("NOVEL_SHARED_TTS_WAIT_LIMIT");
                // 전송 여부가 불분명하거나 응답을 해석할 수 없으면 자동으로 유료 작업을 다시 만들지 않는다.
                if (!(error instanceof NovelRequestError)) {
                    if (error instanceof Error || (error && typeof error === "object" && "name" in error)) {
                        if (error.name === "SyntaxError") throw new Error("INVALID_AUDIO_CONTRACT");
                        if (error.name === "TypeError" || error.name === "NetworkError")
                            throw new Error("NOVEL_AUDIO_NETWORK_ERROR");
                    }
                    throw error;
                }

                // 진행 중인 Qwen 원문만 같은 본문으로 다시 연결한다. 즉시 응답이 반복되면 연속 호출을 줄인다.
                if (body.retryAttempt !== undefined && error.status === 409
                    && error.code === "NOVEL_SHARED_TTS_PENDING" && error.retryable) {
                    // 정상적인 장기 대기는 시간으로 제한하고, 즉시 응답만 연속 횟수를 센다.
                    const immediate = performance.now() - sent < IMMEDIATE_REPLY_MS;
                    immediateReplies = immediate ? immediateReplies + 1 : 0;
                    if (immediateReplies >= MAX_IMMEDIATE_REPLIES) throw new Error("NOVEL_SHARED_TTS_WAIT_LIMIT");
                    onWait?.("pending");
                    if (immediate) await waitForAudio(active, RECHECK_DELAY_MS);
                    continue;
                }

                // 합성 전 대기열 거절은 이전 정책대로 세 번까지만 기다린다.
                if (error.status === 429 && error.code === "AUDIO_QUEUE_FULL" && queueRetries < 3) {
                    queueRetries += 1;
                    onWait?.("queue");
                    await waitForAudio(active, 1000 * queueRetries);
                    continue;
                }

                // 서버가 묶음과 합성 키를 고정한 시도에만 다시 연결한다. 409와 교차해도 횟수와 기한을 초기화하지 않는다.
                if (reconnects < SERVICE_RECONNECT_MS.length && canReconnectAudio(body, traceId, error)) {
                    const delay = SERVICE_RECONNECT_MS[reconnects++];
                    if (performance.now() - started + delay >= timeoutMs) {
                        throw new Error("NOVEL_SHARED_TTS_WAIT_LIMIT");
                    }
                    onWait?.("reconnect");
                    await waitForAudio(active, delay);
                    continue;
                }

                // 프록시가 서비스 오류 코드를 바꿔도 기기 재생 권한 오류로 안내하지 않는다.
                if (error.status === 503 && !error.code.startsWith("NOVEL_SHARED_TTS_")
                    && error.code !== "NOVEL_VOICE_UNAVAILABLE" && error.code !== "NOVEL_QWEN_AUDIO_NOT_PREPARED") {
                    throw new NovelRequestError("NOVEL_HTTP_503", error.status);
                }
                throw error;
            }
        }
    }, timeoutMs);
}

export const novelReaderService = {
    async snapshot(base: string, signal: AbortSignal, traceId?: string, targetLanguage: NovelTargetLanguage = "ko") {
        return parseReaderSnapshot(await request(`${base}/reader${targetLanguage === "en" ? "?targetLanguage=en" : ""}`, signal, undefined, traceId), targetLanguage);
    },
    async translate(base: string, revision: string, idempotencyKey: string, retryFailed: boolean, signal: AbortSignal, traceId?: string, targetLanguage: NovelTargetLanguage = "ko") {
        return parseReaderSnapshot(await request(`${base}/translations`, signal, { revision, idempotencyKey, retryFailed, targetLanguage }, traceId), targetLanguage);
    },
    async status(base: string, jobId: string, signal: AbortSignal, traceId?: string, targetLanguage: NovelTargetLanguage = "ko") {
        return parseReaderSnapshot(await request(`${base}/translations/${encodeURIComponent(jobId)}`, signal, undefined, traceId), targetLanguage);
    },
    /** 원래 작업과 문서 revision으로 재시도를 요청한다. 조각 지정이 있을 때만 본문에 넣고 수정된 리더 상태를 반환한다. */
    async repair(
        base: string,
        jobId: string,
        revision: string,
        idempotencyKey: string,
        segmentId: string | undefined,
        signal: AbortSignal,
        traceId: string,
        targetLanguage: NovelTargetLanguage = "ko"
    ) {
        return parseReaderSnapshot(
            await request(
                `${base}/translations/${encodeURIComponent(jobId)}/repair`,
                signal,
                { revision, idempotencyKey, ...(segmentId ? { segmentId } : {}) },
                traceId
            ),
            targetLanguage
        );
    },
    async cancel(base: string, jobId: string, signal: AbortSignal, traceId: string, targetLanguage: NovelTargetLanguage = "ko") {
        return parseReaderSnapshot(await request(`${base}/translations/${encodeURIComponent(jobId)}/cancel`, signal, {}, traceId), targetLanguage);
    },
    /** 검증한 음성 자산 한 조각을 Blob으로 반환한다. 요청한 문장이나 정책이 달라지면 재생에 넘기지 않는다. */
    async audio(
        base: string,
        revision: string,
        segmentId: string,
        language: NovelLanguage,
        partIndex: number,
        signal: AbortSignal,
        traceId?: string,
        targetLanguage: NovelTargetLanguage = "ko",
        voice: NovelVoice = "marin",
        bufferMs?: number,
        afterSegmentId?: string,
        retryAttempt?: number,
        batchNextSegmentIds?: string[],
        onWait?: (stage: NovelAudioWait) => void,
    ): Promise<NovelAudioPart> {
        if (language !== "ja" && language !== targetLanguage) throw new Error("INVALID_TRANSLATION_TARGET");

        const fish = voice.startsWith("fish-audio-");
        const qwen = voice.startsWith("qwen-prepared-");
        // 잘못된 시도 번호가 JSON 변환으로 생략되어 다른 작업으로 접수되는 것을 막는다.
        if (qwen && language === "ja" && retryAttempt !== undefined
            && (!Number.isInteger(retryAttempt) || retryAttempt < 0 || retryAttempt > 31)) {
            throw new Error("INVALID_AUDIO_RETRY_ATTEMPT");
        }

        // 같은 ID 목록으로 진행 중 요청을 조회한다. 다른 언어·명시 재시도·긴 문장의 뒷부분은 단독으로 처리한다.
        const batch = qwen && language === "ja" && partIndex === 0 && (retryAttempt ?? 0) === 0
            && batchNextSegmentIds?.length;
        const value = await requestAudio(`${base}/audio`, signal, {
            revision, segmentId, language, partIndex, targetLanguage, ...(voice !== "marin" ? { voice } : {}),
            ...(qwen && bufferMs !== undefined ? { bufferMs: Math.min(3_600_000, bufferMs) } : {}),
            ...(qwen && afterSegmentId !== undefined ? { afterSegmentId } : {}),
            ...(batch && batchNextSegmentIds ? { batchNextSegmentIds: [...batchNextSegmentIds] } : {}),
            // 원문 Qwen은 첫 시도도 0으로 명시해 대기를 이어갈 수 있음을 알린다.
            ...(qwen && language === "ja" ? { retryAttempt: retryAttempt ?? 0 } : {}),
        }, traceId, onWait);

        // 보이스에 맞는 제공자와 정책, 현재 문장과 원문 버전을 확인한 뒤에만 디코딩한다.
        const expectedProvider = qwen ? "qwen" : fish ? "fish" : "openai";
        const expectedPolicy = fish ? `${voice}-` : "pronunciation-plain-v1-cedar-normal|";
        if (!value || typeof value !== "object") throw new Error("INVALID_AUDIO_CONTRACT");

        const dto = value as Record<string, unknown>;
        // 기본 보이스 요청에는 서버가 공개된 일본어 Opus를 우선 반환할 수 있다.
        const publishedOriginal = voice === "marin" && language === "ja" && dto.provider === "qwen"
            && dto.audioPolicyVersion === "qwen-prepared-01-v1|qwen3-tts-0.6b-base-int4"
            && dto.cacheDisposition === "HIT" && dto.contentType === "audio/ogg";
        // 신규 합성은 명시적으로 선택한 일본어 Qwen Opus에만 허용한다. 기존 개인 WAV 캐시도 재생한다.
        const generatedOriginal = language === "ja" && dto.contentType === "audio/ogg"
            && dto.cacheDisposition === "GENERATED";
        const validPolicy = qwen
            ? dto.audioPolicyVersion === `${voice}-v1|qwen3-tts-0.6b-base-int4`
                && (dto.cacheDisposition === "HIT" || generatedOriginal)
            : voice === "marin" || (typeof dto.audioPolicyVersion === "string"
                && dto.audioPolicyVersion.startsWith(expectedPolicy));
        const providerMatches = publishedOriginal
            || (typeof dto.provider === "string" && dto.provider.toLowerCase() === expectedProvider);
        if (dto.revision !== revision || dto.segmentId !== segmentId || dto.language !== language || dto.partIndex !== partIndex
            || !validPolicy
            || (dto.targetLanguage !== undefined && dto.targetLanguage !== targetLanguage)
            || !Number.isInteger(dto.partCount) || Number(dto.partCount) < 1 || Number(dto.partCount) > 32 || partIndex >= Number(dto.partCount)
            || !providerMatches
            || typeof dto.contentType !== "string"
            || !["audio/wav", "audio/x-wav", "audio/mpeg", "audio/mp3", "audio/ogg"].includes(dto.contentType)
            || typeof dto.audioBase64 !== "string" || dto.audioBase64.length === 0 || dto.audioBase64.length > 12_000_000) {
            throw new Error("INVALID_AUDIO_CONTRACT");
        }

        // 다음 조각에서 서버가 기다린 시간은 시작 버퍼를 계산하는 브라우저 요청 시간과 분리한다.
        const timings = dto.timings as Record<string, unknown> | undefined;
        const wait = timings?.predecessorWaitMs;
        const predecessorWaitMs = qwen && afterSegmentId !== undefined
            && typeof wait === "number" && Number.isSafeInteger(wait) && wait >= 0 ? wait : undefined;

        // 제안한 ID 수와 실제 묶음 크기는 다를 수 있다. 저장본이나 불완전한 경계 정보는 순서대로 읽는다.
        const size = timings?.batchSize;
        const position = timings?.batchPosition;
        const confirmedBatch = qwen && generatedOriginal && dto.cacheHit !== true
            && partIndex === 0 && dto.partCount === 1 && (retryAttempt ?? 0) === 0
            && typeof size === "number" && Number.isSafeInteger(size) && size >= 2 && size <= 8
            && typeof position === "number" && Number.isSafeInteger(position) && position >= 1 && position <= size;

        // 현재 요청과 일치하는 계약을 확인한 뒤에만 바이트 버퍼와 Blob을 만든다.
        const bytes = Uint8Array.from(atob(dto.audioBase64), char => char.charCodeAt(0));
        return {
            revision, segmentId, language, partIndex, partCount: Number(dto.partCount), blob: new Blob([bytes], { type: String(dto.contentType) }),
            durationSeconds: typeof dto.durationSeconds === "number" && Number.isFinite(dto.durationSeconds) && dto.durationSeconds > 0
                ? dto.durationSeconds : undefined,
            cacheHit: dto.cacheHit === true || dto.cacheDisposition === "HIT", audioPolicyVersion: typeof dto.audioPolicyVersion === "string" ? dto.audioPolicyVersion : undefined,
            freshSynthesis: generatedOriginal && dto.freshSynthesis === true,
            ...(predecessorWaitMs !== undefined ? { predecessorWaitMs } : {}),
            ...(confirmedBatch ? { batchSize: size, batchPosition: position } : {}),
            ...(qwen && language === "ja" && timings?.deliveryMs !== undefined ? { delivery: {
                serverMs: elapsedMs(timings.deliveryMs), beforeMs: elapsedMs(timings.beforeObtainMs),
                doneMs: elapsedMs(timings.obtainDoneMs), verified: timings.verifiedFollower === true,
            } } : {}),
            transport: dto.transport as NovelTransportTiming
        };
    },
};
