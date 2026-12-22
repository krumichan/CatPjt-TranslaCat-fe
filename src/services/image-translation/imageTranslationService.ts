import { apiClient } from "@/lib/apiClient";
import { imageJobLinks } from "@/features/image-translation/model";
import type { CreateImageJob, ImageJob, ImagePage, ImageUpload } from "@/features/image-translation/model";
import { signedImageAssetUrl } from "@/features/image-translation/signedImageAsset";

const JOBS_PATH = "/image-translation/jobs";
const UPLOAD_SLOTS = 4;

export class ImageTranslationRequestError extends Error {
    readonly status: number;
    readonly code?: string;
    readonly retryAfterSeconds?: number;
    readonly openJobIds: string[];

    /** 사용자 화면과 재시도 판단에 필요한 HTTP 상태, 공개 오류 코드와 서버가 제시한 대기 시간을 보관한다. */
    constructor(status: number, code?: string, retryAfterSeconds?: number, openJobIds?: unknown) {
        super(code ?? String(status));
        this.name = "ImageTranslationRequestError";
        this.status = status;
        this.code = code;
        this.retryAfterSeconds = retryAfterSeconds;
        this.openJobIds = status === 429 && code === "QUOTA_EXCEEDED" ? imageJobLinks(openJobIds) : [];
    }
}

type ImageRequest = { signal: AbortSignal; sessionId?: string };
type JobAction = "prepare" | "start" | "cancel" | "retry";
type PageActionBody = { pageIds: string[]; revision: number };

// 현재 인증 세션과 요청의 취소 신호로 BE 응답 본문을 읽는다. HTTP 실패나 형식 오류는 공개 코드와 대기 시간만 담은 오류로 변환한다.
async function readImageResponse<T>(path: string, init: RequestInit, request: ImageRequest): Promise<T> {
    // 호출자가 취소하거나 30초가 지나면 같은 요청을 중단한다. 로그인 세션은 공용 API 호출에만 전달한다.
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(30_000)]);
    const response = await apiClient(
        path,
        { ...init, signal, cache: "no-store", credentials: "omit", redirect: "error" },
        request.sessionId,
    );
    const envelope = await response.json().catch(() => null) as {
        body?: (T & { errorCode?: string; openJobIds?: unknown }) | null;
    } | null;

    // HTTP 성공이어도 본문 계약을 충족해야 결과로 반환한다. 실패 시 원본 응답 대신 공개 필드만 읽는다.
    if (!response.ok || !envelope?.body) {
        const retryAfter = Number(response.headers.get("Retry-After"));
        throw new ImageTranslationRequestError(
            response.ok ? 502 : response.status,
            envelope?.body?.errorCode,
            Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : undefined,
            envelope?.body?.openJobIds,
        );
    }
    return envelope.body;
}

/** 파일·ZIP·허용 링크에 대한 작업과 필요한 업로드 티켓을 만든다. */
export function createImageJob(payload: CreateImageJob, key: string, request: ImageRequest): Promise<ImageJob> {
    return readImageResponse(JOBS_PATH, {
        method: "POST",
        headers: { "Idempotency-Key": key },
        body: JSON.stringify(payload),
    }, request);
}

/** 소유한 작업의 최신 상태를 조회한다. */
export function getImageJob(jobId: string, request: ImageRequest): Promise<ImageJob> {
    return readImageResponse(`${JOBS_PATH}/${jobId}`, {}, request);
}

/** 비동기 준비·실행·취소·재시도를 동일한 작업 API에 보낸다. */
export function changeImageJob(
    jobId: string,
    action: JobAction,
    key: string,
    request: ImageRequest,
    body?: PageActionBody | { ifIncomplete: true },
): Promise<ImageJob> {
    return readImageResponse(`${JOBS_PATH}/${jobId}/${action}`, {
        method: "POST",
        headers: { "Idempotency-Key": key },
        body: body ? JSON.stringify(body) : undefined,
    }, request);
}

/** 작업과 페이지의 OCR·번역 상세를 조회한다. 원본 주소는 서명 주소 계약을 통과한 값만 노출한다. */
export async function getImagePage(jobId: string, pageId: string, request: ImageRequest): Promise<ImagePage> {
    const page = await readImageResponse<ImagePage>(`${JOBS_PATH}/${jobId}/pages/${pageId}`, {}, request);

    // 페이지 응답을 받더라도 원본 주소의 허용 조건은 별도로 확인한다. 주소가 유효하지 않으면 다른 페이지 데이터는 그대로 보여 준다.
    const originalURL = signedImageAssetUrl(page.originalURL, "original")?.href;
    return { ...page, originalURL };
}

// 서명된 객체 주소에는 사용자 세션의 헤더나 쿠키를 사용하지 않는다.
async function putImageUpload(ticket: ImageUpload, file: File, signal: AbortSignal): Promise<void> {
    const url = signedImageAssetUrl(ticket.url, "upload");
    if (!url || ticket.method !== "PUT") {
        throw new ImageTranslationRequestError(400, "INVALID_UPLOAD_URL");
    }
    if (Date.parse(ticket.expiresAt) <= Date.now()) {
        throw new ImageTranslationRequestError(410, "UPLOAD_EXPIRED");
    }

    // 두 서버의 업로드 티켓에서 정의한 Content-Type만 보낸다.
    const contentType = new Headers(ticket.headers).get("Content-Type");
    if (!contentType || !["application/zip", "image/jpeg", "image/png", "image/webp"].includes(contentType)) {
        throw new ImageTranslationRequestError(400, "INVALID_UPLOAD_URL");
    }
    const response = await fetch(url, {
        method: "PUT",
        headers: { "Content-Type": contentType },
        body: file,
        credentials: "omit",
        redirect: "error",
        referrerPolicy: "no-referrer",
        signal: AbortSignal.any([signal, AbortSignal.timeout(180_000)]),
    });
    if (!response.ok) throw new ImageTranslationRequestError(response.status, "UPLOAD_FAILED");
}

/** 티켓과 파일이 정확히 대응할 때만 제한된 병렬 수로 업로드하고 완료 수를 알린다. */
export async function uploadImageFiles(
    tickets: ImageUpload[],
    files: Map<string, File>,
    signal: AbortSignal,
    onProgress: (completed: number) => void,
): Promise<void> {
    const uploadIds = new Set(tickets.map((ticket) => ticket.clientFileId));
    if (tickets.length !== files.size || uploadIds.size !== files.size || [...files.keys()].some((id) => !uploadIds.has(id))) {
        throw new ImageTranslationRequestError(502, "MISSING_UPLOAD_TICKET");
    }

    // 현재 배치의 성공과 실패를 모두 확인한 뒤에만 다음 전송을 시작한다.
    let completed = 0;
    for (let index = 0; index < tickets.length; index += UPLOAD_SLOTS) {
        const group = tickets.slice(index, index + UPLOAD_SLOTS);
        const results = await Promise.allSettled(group.map(async (ticket) => {
            const file = files.get(ticket.clientFileId);
            if (!file) throw new ImageTranslationRequestError(502, "MISSING_UPLOAD_TICKET");
            await putImageUpload(ticket, file, signal);
            completed += 1;
            onProgress(completed);
        }));
        const failed = results.find((result) => result.status === "rejected");
        if (failed) throw failed.reason;
    }
}
