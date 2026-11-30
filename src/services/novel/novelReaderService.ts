import { apiClient } from "@/lib/apiClient";
import { parseReaderSnapshot } from "@/features/novel/readerModel";
import type { NovelAudioPart, NovelLanguage, NovelTransportTiming } from "@/types/novel/reader";
import type { NovelTargetLanguage, NovelVoice } from "@/features/novel/translationLanguage";

export class NovelRequestError extends Error {
    constructor(public code: string, public status: number) { super(code); }
}

export async function novelRequest(path: string, signal: AbortSignal, body?: unknown, traceId?: string): Promise<unknown> {
    if (traceId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(traceId)) throw new Error("INVALID_TRACE_ID");
    const request = new AbortController();
    const cancel = () => request.abort();
    signal.addEventListener("abort", cancel, { once: true });
    if (signal.aborted) cancel();
    const timer = setTimeout(cancel, 90_000);
    try {
        const started = performance.now();
        const response = await apiClient(path, { signal: request.signal, method: body ? "POST" : "GET", headers: traceId ? { "X-Novel-Trace-Id": traceId } : {}, ...(body ? { body: JSON.stringify(body) } : {}) });
        const headersAt = performance.now();
        // 세션 만료의 빈401도 인증 오류로 유지한다. 성공 응답의 잘못된 JSON은 그대로 실패시킨다.
        const envelope = response.ok ? await response.json() : await response.json().catch(() => null);
        if (!response.ok) throw new NovelRequestError(typeof envelope?.body?.code === "string" ? envelope.body.code : `NOVEL_HTTP_${response.status}`, response.status);
        const duration = (header: string) => {
            const value = response.headers.get(header);
            return value !== null && Number.isFinite(Number(value)) && Number(value) >= 0 ? Number(value) : undefined;
        };
        // 원문/번역과 다른 기계의 벽시계는 로그에 넣지 않는다. 현재 요청의 독립 duration만 보존한다.
        return envelope.body && typeof envelope.body === "object" ? {
            ...envelope.body, transport: {
                traceId, requestToHeadersMs: headersAt - started, bodyReadMs: performance.now() - headersAt,
                beDurationMs: duration("X-Novel-Be-Duration-Ms"), beAuthDispatchMs: duration("X-Novel-Be-Auth-Dispatch-Ms"),
                upstreamHeadersMs: duration("X-Novel-Upstream-Headers-Ms"), upstreamDurationMs: duration("X-Novel-Upstream-Duration-Ms"), beValidationMs: duration("X-Novel-Be-Validation-Ms"),
            }
        } : envelope.body;
    } finally {
        clearTimeout(timer);
        signal.removeEventListener("abort", cancel);
    }
}

const request = novelRequest;

// BE가 합성을 시작하지 않았다고 명시한 429만 짧게 기다린다.
async function requestAudio(path: string, signal: AbortSignal, body: object, traceId?: string) {
    for (let attempt = 0; ; attempt += 1) {
        signal.throwIfAborted();
        try {
            return await request(path, signal, body, traceId);
        } catch (error) {
            if (!(error instanceof NovelRequestError) || error.status !== 429 || error.code !== "AUDIO_QUEUE_FULL"
                || attempt >= 3) throw error;
        }

        // 재생 의사가 사라지면 보류 중 요청을 다시 보내지 않는다.
        await new Promise<void>((resolve, reject) => {
            const finish = () => {
                signal.removeEventListener("abort", abort);
                resolve();
            };
            const abort = () => {
                clearTimeout(timer);
                reject(signal.reason);
            };
            const timer = setTimeout(finish, 1000 * (attempt + 1));
            signal.addEventListener("abort", abort, { once: true });
            if (signal.aborted) abort();
        });
    }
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
    async repair(base: string, jobId: string, revision: string, idempotencyKey: string, segmentId: string | undefined, signal: AbortSignal, traceId: string, targetLanguage: NovelTargetLanguage = "ko") {
        return parseReaderSnapshot(await request(`${base}/translations/${encodeURIComponent(jobId)}/repair`, signal, { revision, idempotencyKey, ...(segmentId ? { segmentId } : {}) }, traceId), targetLanguage);
    },
    async cancel(base: string, jobId: string, signal: AbortSignal, traceId: string, targetLanguage: NovelTargetLanguage = "ko") {
        return parseReaderSnapshot(await request(`${base}/translations/${encodeURIComponent(jobId)}/cancel`, signal, {}, traceId), targetLanguage);
    },
    async audio(base: string, revision: string, segmentId: string, language: NovelLanguage, partIndex: number, signal: AbortSignal, traceId?: string, targetLanguage: NovelTargetLanguage = "ko", voice: NovelVoice = "marin"): Promise<NovelAudioPart> {
        if (language !== "ja" && language !== targetLanguage) throw new Error("INVALID_TRANSLATION_TARGET");
        const value = await requestAudio(`${base}/audio`, signal, {
            revision, segmentId, language, partIndex, targetLanguage, ...(voice !== "marin" ? { voice } : {}),
        }, traceId);
        // 보이스에 맞는 제공자와 정책, 현재 문장/revision을 확인한 뒤에만 디코딩한다.
        const fish = voice.startsWith("fish-audio-");
        const qwen = voice.startsWith("qwen-prepared-");
        const expectedProvider = qwen ? "qwen" : fish ? "fish" : "openai";
        const expectedPolicy = fish ? `${voice}-` : "pronunciation-plain-v1-cedar-normal|";
        if (!value || typeof value !== "object") throw new Error("INVALID_AUDIO_CONTRACT");
        const dto = value as Record<string, unknown>;
        // 기본 보이스 요청에는 서버가 공개된 일본어 Opus를 우선 반환할 수 있다.
        const publishedOriginal = voice === "marin" && language === "ja" && dto.provider === "qwen"
            && dto.audioPolicyVersion === "qwen-prepared-01-v1|qwen3-tts-0.6b-base-int4"
            && dto.cacheDisposition === "HIT" && dto.contentType === "audio/ogg";
        const validPolicy = qwen
            ? dto.audioPolicyVersion === `${voice}-v1|qwen3-tts-0.6b-base-int4` && dto.cacheDisposition === "HIT"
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
        const bytes = Uint8Array.from(atob(dto.audioBase64), char => char.charCodeAt(0));
        return {
            revision, segmentId, language, partIndex, partCount: Number(dto.partCount), blob: new Blob([bytes], { type: String(dto.contentType) }),
            durationSeconds: typeof dto.durationSeconds === "number" && Number.isFinite(dto.durationSeconds) && dto.durationSeconds > 0
                ? dto.durationSeconds : undefined,
            cacheHit: dto.cacheHit === true || dto.cacheDisposition === "HIT", audioPolicyVersion: typeof dto.audioPolicyVersion === "string" ? dto.audioPolicyVersion : undefined,
            transport: dto.transport as NovelTransportTiming
        };
    },
};
