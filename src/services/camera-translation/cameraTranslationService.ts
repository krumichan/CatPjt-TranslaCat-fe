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
        image?: { inputToImage?: number[] };
        regions: {
            segmentId: string; sourceText: string; readingOrder: number;
            polygon?: number[][]; writingMode?: string; confidence?: number | null;
        }[];
    } | null;
};
type Translation = {
    requestId: string;
    segments: (CameraTranslationLine & { status: "TRANSLATED" | "FAILED" })[];
};

/** HTTP 상태와 단어장 오류 코드를 노출하고 응답 원문을 담지 않는다. */
export class CameraRequestError extends Error {
    /** 상태는 동시 수정 충돌을, 선택 코드는 목록 커서 재설정을 판정한다. */
    constructor(readonly status: number, readonly code?: string, readonly retryAfter?: number) {
        super(String(status));
    }
}

/** 요청 식별용 무작위 UUID v4를 만든다. HTTP 미리보기에서도 호출할 수 있으며 값을 보관하지 않는다. */
export function newCameraRequestId(): string {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
    bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;

    // 버전과 variant 비트를 먼저 정한 뒤 같은 바이트를 UUID 표기 순서로 직렬화한다.
    const hex = Array.from(bytes, (value) => value.toString(16).padStart(2, "0")).join("");
    return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}

/** 지정 세션으로 요청을 전송하며 화면 취소 또는 30초 제한을 적용한다. 실패에는 HTTP 상태와 허용된 단어장 코드만 전달한다. */
async function send(path: string, init: RequestInit, scope: CameraRequestScope): Promise<Response> {
    const signal = AbortSignal.any([scope.signal, AbortSignal.timeout(30_000)]);
    const response = await apiClient(path, { ...init, signal, cache: "no-store" }, scope.sessionId);

    // 단어장의 400에서만 커서 복구에 쓰는 코드를 확인하고 다른 오류 응답의 본문은 노출하지 않는다.
    if (!response.ok) {
        const wordbookInputError = response.status === 400 && path.split("?")[0] === WORDS;
        const error = wordbookInputError
            ? await response.json().catch(() => null) as { body?: { errorCode?: unknown } } | null
            : null;
        const code = typeof error?.body?.errorCode === "string" ? error.body.errorCode : undefined;
        const delay = Number(response.headers.get("Retry-After"));
        throw new CameraRequestError(response.status, code, delay > 0 ? Math.ceil(delay) : undefined);
    }
    return response;
}

/** 성공 응답 봉투의 body를 반환한다. 본문이 null 또는 누락이면 UI에 502 계약 오류를 전달한다. */
async function read<T>(path: string, init: RequestInit, scope: CameraRequestScope): Promise<T> {
    const response = await send(path, init, scope);

    // HTTP 성공을 확인한 뒤에만 데이터 본문을 읽어 실패 응답을 결과로 해석하지 않는다.
    const result = await response.json() as { body?: T | null };
    if (result.body == null) throw new CameraRequestError(502);
    return result.body;
}

/** 다음 OCR 조회 전 800ms 대기한다. 이미 취소됐거나 대기 중 취소되면 같은 취소 이유로 실패한다. */
function waitForPoll(signal: AbortSignal): Promise<void> {
    signal.throwIfAborted();

    // 정상 타이머와 취소 핸들러가 각각 반대쪽 대기를 정리해 화면이 닫힌 뒤 조회하지 않게 한다.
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
        // OCR의 행 우선 2×3 변환을 역으로 적용한다. 구 응답에 좌표가 없으면 텍스트만 남긴다.
        const [a, b, c, d, e, f] = result.image?.inputToImage ?? [1, 0, 0, 0, 1, 0];
        const det = a * e - b * d;
        return [...result.regions].sort((a, b) => a.readingOrder - b.readingOrder)
            .map(({ segmentId, sourceText, polygon, writingMode, confidence }) => ({
                id: segmentId, text: sourceText.trim(), writingMode, confidence,
                polygon: Math.abs(det) > 1e-12 ? polygon?.map(([x, y]) => [
                    (e * (x - c) - b * (y - f)) / det,
                    (a * (y - f) - d * (x - c)) / det,
                ]) : undefined,
            }))
            .filter(({ text }) => text.length > 0);
    } finally {
        // 이미지가 바뀌거나 읽기가 실패해도 다른 세션으로 삭제를 보내지 않는다.
        void send(path, { method: "DELETE" }, {
            sessionId: scope.sessionId,
            signal: AbortSignal.timeout(5_000),
        }).catch(() => undefined);
    }
}

/** 선택 구간을 전송하고 입력 ID 순서로 번역 결과를 돌려준다. 해당 요청에 없는 번역은 null, 응답 요청 ID 불일치는 502다. */
export async function translateCameraSegments(
    segments: CameraSegment[],
    pair: CameraLanguagePair,
    scope: CameraRequestScope,
): Promise<CameraTranslationLine[]> {
    const requestId = newCameraRequestId();
    const result = await read<Translation>("/image-translation/translations", {
        method: "POST",
        body: JSON.stringify({ ...pair, requestId, mode: "STILL", segments: segments.map(({ id, text, context }) => ({ id, text, context })) }),
    }, scope);

    // 응답이 같은 요청인지 판정한 뒤 원래 선택 순서로 조립해 처리 순서가 UI에 번지지 않게 한다.
    if (result.requestId !== requestId) throw new CameraRequestError(502);
    return segments.map(({ id }) => {
        const line = result.segments.find((item) => item.id === id);
        return { id, translatedText: line?.status === "TRANSLATED" ? line.translatedText : null };
    });
}

/** 같은 저장을 다시 시도할 때도 호출자가 전달한 키를 사용한다. */
export async function saveWordbookEntry(
    draft: WordbookDraft,
    sourceKind: CameraImageSource | "NOVEL",
    key: string,
    scope: CameraRequestScope,
): Promise<void> {
    await read(WORDS, {
        method: "POST",
        headers: { "Idempotency-Key": key },
        body: JSON.stringify({ ...draft, sourceKind }),
    }, scope);
}

/** 지정한 세션의 단어장을 최대 30개씩 조회한다. 커서를 생략하면 첫 페이지이고 HTTP/본문 오류는 호출자에 전달한다. */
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
