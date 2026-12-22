export const DOCUMENT_TRANSLATION_PATH = "/document-translation";
export const DOCUMENT_LANGUAGE_OPTIONS = ["ja", "ko", "en"] as const;
export const DOCUMENT_FORMATS = ["pptx", "docx", "xlsx"] as const;
export const DOCUMENT_MAX_FILE_BYTES = 10 * 1024 * 1024;

export type DocumentLanguage = (typeof DOCUMENT_LANGUAGE_OPTIONS)[number];
export type DocumentSourceLanguage = "auto" | DocumentLanguage;
export type DocumentFormat = (typeof DOCUMENT_FORMATS)[number];

export type DocumentJobStatus =
    | "QUEUED" | "VALIDATING" | "TRANSLATING" | "REPACKING" | "CANCELLING"
    | "SUCCEEDED" | "FAILED" | "CANCELLED" | "EXPIRED";

export type DocumentWarningCode = "UNSUPPORTED_CONTENT" | "LAYOUT_REVIEW" | "FORMULA_RESULT_MAY_CHANGE";

export type DocumentJob = {
    jobId: string;
    status: DocumentJobStatus;
    format: DocumentFormat;
    fileName: string;
    sourceLanguage: DocumentSourceLanguage;
    targetLanguage: DocumentLanguage;
    completedSegments: number;
    totalSegments: number | null;
    warnings: { code: DocumentWarningCode; count: number; locations: string[] }[];
    errorCode: string | null;
    retryable: boolean;
    downloadPath: string | null;
    outputSizeBytes?: number | null;
    createdAt: string;
    expiresAt: string;
};

export type DocumentUpload = {
    file: File;
    sourceLanguage: DocumentSourceLanguage;
    targetLanguage: DocumentLanguage;
};

const JOB_ID_PATTERN = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;

/** API와 작업 URL에서 사용하는 표준 UUID 문자열을 확인한다. */
export function isDocumentJobId(value: string): boolean {
    return JOB_ID_PATTERN.test(value);
}

/** 받아들인 작업 ID를 locale이 없는 App Router 경로로 만든다. */
export function documentJobPath(jobId: string): string {
    return DOCUMENT_TRANSLATION_PATH + "/jobs/" + jobId;
}

/** 상태가 바뀔 수 있는 작업만 주기적으로 조회한다. */
export function isActiveDocumentJob(status: DocumentJobStatus): boolean {
    return status === "QUEUED" || status === "VALIDATING" || status === "TRANSLATING"
        || status === "REPACKING" || status === "CANCELLING";
}

/** 화면 표시와 클릭 시점에 같은 기준으로 유효 기한·취소·결과 1회 수령 계약을 판정한다. */
export function documentActions(
    job: Pick<DocumentJob, "status" | "expiresAt" | "retryable" | "downloadPath">,
    now: number,
    delivery: "idle" | "checking" | "downloaded",
) {
    const expires = Date.parse(job.expiresAt);
    const expired = job.status === "EXPIRED" || !Number.isFinite(expires) || now >= expires;
    const active = !expired && isActiveDocumentJob(job.status);

    // 중단된 응답의 기존 URL은 조회 전까지 재사용하지 않는다. 취소 시 원본은 폐기된다.
    return {
        expired,
        active,
        canCancel: active && job.status !== "CANCELLING",
        canRetry: !expired && job.status === "FAILED" && job.retryable,
        canDownload: !expired && job.status === "SUCCEEDED" && !!job.downloadPath && delivery === "idle",
        consumed: !expired && job.status === "SUCCEEDED" && !job.downloadPath && delivery === "idle",
    };
}

/** 로컬에서 판정할 수 있는 파일 크기와 확장자 오류를 반환한다. */
export function documentUploadError(file: File): string | undefined {
    if (file.size === 0) {
        return "EMPTY_FILE";
    }
    if (file.size > DOCUMENT_MAX_FILE_BYTES) {
        return "FILE_TOO_LARGE";
    }

    // MIME은 브라우저에서 비어 있을 수 있으므로 실제 형식 검사는 BE에서 시행한다.
    const suffix = file.name.match(/\.([^.]+)$/)?.[1]?.toLowerCase();
    return DOCUMENT_FORMATS.some((format) => format === suffix) ? undefined : "UNSUPPORTED_FORMAT";
}

/** 작업 메타데이터로 결과 다운로드 이름을 반환한다. 이름의 경로·제어 문자를 치환하고 번역 언어와 결과 확장자를 붙인다. */
export function documentResultFileName(job: Pick<DocumentJob, "fileName" | "targetLanguage" | "format">): string {
    const cleanName = job.fileName.replace(/[/\\\u0000-\u001f\u007f]/g, "_");
    const basename = cleanName.replace(/\.[^.]+$/, "").trim() || "translation";

    // 한 번 정리한 기본 이름에 실제 결과 형식을 붙여 원래 확장자를 중복하지 않는다.
    return [basename, job.targetLanguage, job.format].join(".");
}
