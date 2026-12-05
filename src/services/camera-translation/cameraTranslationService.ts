import { apiClient } from "@/lib/apiClient";
import type {
    CameraImageSource,
    CameraLanguagePair,
    CameraSegment,
    WordbookDraft,
    WordbookEntry,
    WordbookPage,
} from "@/features/camera-translation/model";

const OCR_JOBS = "/image-translation/ocr-jobs";
const WORDS = "/wordbook/entries";

export type CameraRequestScope = { sessionId: string; signal: AbortSignal };
export type CameraTranslationLine = { id: string; translatedText: string | null };

type OcrJob = {
    jobId: string;
    status: "QUEUED" | "RUNNING" | "SUCCEEDED" | "FAILED" | "CANCELED";
    result?: {
        schemaVersion: number;
        imageId: string;
        regions: { segmentId: string; sourceText: string; readingOrder: number }[];
    } | null;
};
type Translation = {
    requestId: string;
    segments: (CameraTranslationLine & { status: "TRANSLATED" | "FAILED" })[];
};

/** HTTP 상태와 단어장 오류 코드를 노출하고 응답 원문을 담지 않는다. */
export class CameraRequestError extends Error {
    /** 상태는 동시 수정 충돌을, 선택 코드는 목록 커서 재설정을 판정한다. */
    constructor(readonly status: number, readonly code?: string) {
        super(String(status));
    }
}

/** HTTP 개발 미리보기에서도 세션을 넘어서 재사용되지 않는 UUID를 만든다. */
export function newCameraRequestId(): string {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
    bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
    const hex = Array.from(bytes, (value) => value.toString(16).padStart(2, "0")).join("");
    return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}

/** 인증이 고정된 요청만 보내고 화면에 내부 오류 본문을 노출하지 않는다. */
async function send(path: string, init: RequestInit, scope: CameraRequestScope): Promise<Response> {
    const signal = AbortSignal.any([scope.signal, AbortSignal.timeout(30_000)]);
    const response = await apiClient(path, { ...init, signal, cache: "no-store" }, scope.sessionId);
    if (!response.ok) {
        const wordbookInputError = response.status === 400 && path.split("?")[0] === WORDS;
        const error = wordbookInputError
            ? await response.json().catch(() => null) as { body?: { errorCode?: unknown } } | null
            : null;
        const code = typeof error?.body?.errorCode === "string" ? error.body.errorCode : undefined;
        throw new CameraRequestError(response.status, code);
    }
    return response;
}

/** 응답 봉투의 값만 추출한다. */
async function read<T>(path: string, init: RequestInit, scope: CameraRequestScope): Promise<T> {
    const response = await send(path, init, scope);
    const result = await response.json() as { body?: T | null };
    if (result.body == null) throw new CameraRequestError(502);
    return result.body;
}

/** 대기 중인 화면이 취소되면 조회 타이머를 해제한다. */
function waitForPoll(signal: AbortSignal): Promise<void> {
    signal.throwIfAborted();
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
            signal.removeEventListener("abort", abort);
            resolve();
        }, 800);
        const abort = () => {
            clearTimeout(timer);
            reject(signal.reason);
        };
        signal.addEventListener("abort", abort, { once: true });
    });
}

/** 선택 이미지의 OCR을 요청하고 인식 순서를 보존해 반환한다. */
export async function recognizeCameraImage(
    image: Blob,
    pair: CameraLanguagePair,
    scope: CameraRequestScope,
): Promise<CameraSegment[]> {
    const imageId = newCameraRequestId();
    const form = new FormData();
    form.set("image", image, image.type === "image/png" ? "input.png" : "input.jpg");
    form.set("imageId", imageId);
    form.set("sourceLanguage", pair.sourceLanguage);

    const jobScope = { ...scope, signal: AbortSignal.any([scope.signal, AbortSignal.timeout(90_000)]) };
    let job = await read<OcrJob>(OCR_JOBS, {
        method: "POST",
        headers: { "Idempotency-Key": newCameraRequestId() },
        body: form,
    }, jobScope);
    const path = `${OCR_JOBS}/${encodeURIComponent(job.jobId)}`;

    // 비동기 OCR 결과가 요청한 이미지에 속할 때만 현재 화면에 전달한다.
    try {
        while (job.status === "QUEUED" || job.status === "RUNNING") {
            await waitForPoll(jobScope.signal);
            job = await read<OcrJob>(path, {}, jobScope);
        }

        const result = job.result;
        if (job.status !== "SUCCEEDED" || result?.schemaVersion !== 1 || result.imageId !== imageId) {
            throw new CameraRequestError(502);
        }
        return [...result.regions].sort((a, b) => a.readingOrder - b.readingOrder)
            .map(({ segmentId, sourceText }) => ({ id: segmentId, text: sourceText.trim() }))
            .filter(({ text }) => text.length > 0);
    } finally {
        // 이미지가 바뀌거나 읽기가 실패해도 다른 세션으로 삭제를 보내지 않는다.
        void send(path, { method: "DELETE" }, {
            sessionId: scope.sessionId,
            signal: AbortSignal.timeout(5_000),
        }).catch(() => undefined);
    }
}

/** 화면에서 선택한 표현만 번역하고 같은 요청의 표현 ID를 유지한다. */
export async function translateCameraSegments(
    segments: CameraSegment[],
    pair: CameraLanguagePair,
    scope: CameraRequestScope,
): Promise<CameraTranslationLine[]> {
    const requestId = newCameraRequestId();
    const result = await read<Translation>("/image-translation/translations", {
        method: "POST",
        body: JSON.stringify({ ...pair, requestId, mode: "STILL", segments }),
    }, scope);
    if (result.requestId !== requestId) throw new CameraRequestError(502);
    return segments.map(({ id }) => {
        const line = result.segments.find((item) => item.id === id);
        return { id, translatedText: line?.status === "TRANSLATED" ? line.translatedText : null };
    });
}

/** 같은 저장을 다시 시도할 때도 호출자가 전달한 키를 사용한다. */
export async function saveWordbookEntry(
    draft: WordbookDraft,
    sourceKind: CameraImageSource,
    key: string,
    scope: CameraRequestScope,
): Promise<void> {
    await read(WORDS, {
        method: "POST",
        headers: { "Idempotency-Key": key },
        body: JSON.stringify({ ...draft, sourceKind }),
    }, scope);
}

/** 현재 계정의 단어장을 서버가 발급한 커서로 이어서 조회한다. */
export function readWordbook(cursor: string | null, scope: CameraRequestScope): Promise<WordbookPage> {
    const query = new URLSearchParams({ limit: "30" });
    if (cursor) query.set("cursor", cursor);
    return read(`${WORDS}?${query}`, {}, scope);
}

/** 사용자가 본 버전 그대로일 때만 단어장에서 제거한다. */
export async function deleteWordbookEntry(entry: WordbookEntry, scope: CameraRequestScope): Promise<void> {
    await send(`${WORDS}/${encodeURIComponent(entry.id)}`, {
        method: "DELETE",
        headers: { "If-Match": `"${entry.version}"` },
    }, scope);
}
