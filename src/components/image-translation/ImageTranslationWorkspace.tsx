"use client";

import { ServiceHeading } from "@/components/service-select/ServiceHeading";
import { useLocale, useTranslations } from "next-intl";

import { canCancelImageJob, imageUploadActions } from "@/features/image-translation/model";
import { getImageTranslationMessages, type ImageTranslationMessages } from "@/features/image-translation/messages";
import { useImageJob } from "@/features/image-translation/useImageJob";
import { ImageTranslationRequestError } from "@/services/image-translation/imageTranslationService";

import { ImageTranslationAttribution } from "./ImageTranslationAttribution";
import { ImageTranslationInputs, panelStyle, quietButton } from "./ImageTranslationInputs";
import { ImageTranslationJobReader } from "./ImageTranslationJobReader";
import { ImageTranslationPageSelection } from "./ImageTranslationPageSelection";

// 이미지 작업의 읽기·변경·전송 오류를 화면 문구로 바꾼다. 응답의 내부 값은 표시하지 않고 기존 스냅샷의 유무로 읽기 안내를 고른다.
function failureMessage(
    error: unknown,
    messages: ImageTranslationMessages,
    stage: "read" | "action" | "upload",
    hasSnapshot: boolean,
): string {
    // 메시지는 원인과 요청 단계에 맞는 알려진 항목을 먼저 고른다. 매핑이 없으면 단계의 공통 문구를 쓴다.
    if (error instanceof ImageTranslationRequestError) {
        if (error.status === 410 || error.code === "UPLOAD_EXPIRED" || error.code === "UPLOAD_TICKET_EXPIRED") {
            return messages.expired;
        }
        if (error.code === "UPLOAD_INCOMPLETE") return messages.uploadIncomplete;
        if (error.code === "QUOTA_EXCEEDED") return messages.quota;
        if (stage === "upload") return messages.uploadFailed;
        if (error.status === 404) return messages.jobNotFound;
        if (error.status === 409) return messages.conflict;
        if (error.status === 422 && stage === "action") return messages.unsupportedLink;
        if (error.status === 429) return messages.rateLimit;
        if (error.status === 503 && stage === "action") return messages.unavailable;
    }

    if (stage === "upload") return messages.uploadFailed;
    if (stage !== "read") return messages.operationFailed;
    return hasSnapshot ? messages.retryReadFailed : messages.unavailable;
}

/** 현재 로그인 세션의 이미지 작업을 입력부터 결과까지 보여 준다. 서버가 돌려준 작업 단계와 리비전으로 읽기·시작·재시도 동작을 연결한다. */
export function ImageTranslationWorkspace({ initialJobId, sessionId }: { initialJobId?: string; sessionId?: string }) {
    const locale = useLocale();
    const nav = useTranslations("Navigation");
    const messages = getImageTranslationMessages(locale);
    const state = useImageJob(initialJobId, sessionId);
    const { job, jobId, busy, readFailure, workFailure, uploadProgress } = state;

    // 진행 표시와 제공할 조작을 현재 스냅샷에서 파생한다. 업로드 오류는 함께 발생한 조회 오류보다 먼저 보여 준다.
    const completed = job ? job.counts.ready + job.counts.noText : 0;
    const remaining = job ? job.counts.pending + job.counts.running : 0;
    const readerStates = ["QUEUED", "RUNNING", "SUCCEEDED", "PARTIAL_FAILED", "FAILED", "CANCELLED"];
    const hasReader = job && job.pages.length > 0 && readerStates.includes(job.status);
    const failure = workFailure ?? readFailure;
    const upload = job && imageUploadActions(job, !!uploadProgress && uploadProgress.done < uploadProgress.total);
    const missing = readFailure?.error instanceof ImageTranslationRequestError
        && [404, 410].includes(readFailure.error.status);

    return (
        <main className="tc-workspace min-h-screen space-y-4">
            <ServiceHeading art="tm-toon" title={nav("imageTranslation")}
                description={jobId ? undefined : nav("panel.comicHint")} />

            {failure && (
                <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100">
                    <p>{failureMessage(failure.error, messages, failure.type, Boolean(job))}</p>
                    {failure.error instanceof ImageTranslationRequestError && failure.error.openJobIds.map((id) => (
                        <a key={id} className={quietButton} href={`?job=${id}`}>
                            {messages.reopen} · {id.slice(0, 8)}
                        </a>
                    ))}
                    {failure.type === "read" && <button type="button" className={quietButton} onClick={state.refreshJob}>{messages.retryRead}</button>}
                </div>
            )}

            {!jobId && <ImageTranslationInputs messages={messages} busy={busy} onSubmit={state.submit} />}

            {jobId && (
                <section className={panelStyle} aria-label={messages.title}>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                        <div data-testid="image-translation-counts" data-job-state={job?.status} role="status" aria-live="polite">
                            <h2 className="font-bold">{job ? messages.statuses[job.status] : messages.waiting}</h2>
                            {hasReader && (
                                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                                    {messages.finish} {completed} / {job.pages.length} · {messages.waiting} {remaining} · {messages.pageStatuses.FAILED} {job.counts.failed}
                                </p>
                            )}
                            {job?.status === "AWAITING_UPLOAD" && uploadProgress && (
                                <p className="text-sm text-slate-600 dark:text-slate-300">
                                    {messages.uploadStatus} {uploadProgress.done} / {uploadProgress.total}
                                </p>
                            )}
                        </div>
                        <div className="flex flex-wrap gap-2">
                            {job && canCancelImageJob(job.status) && !upload?.incomplete && (
                                <button type="button" className={quietButton} disabled={busy} onClick={() => void state.act("cancel")}>{messages.cancel}</button>
                            )}
                            {(upload?.canPrepare || upload?.canContinue) && !busy && (
                                <button type="button" className={quietButton} onClick={() => void state.act("prepare")}>
                                    {upload.canContinue ? messages.continueUpload : messages.prepare}
                                </button>
                            )}
                            {upload?.incomplete && !upload.canContinue && !busy && failure?.type !== "read" && (
                                <button type="button" className={quietButton} onClick={state.refreshJob}>{messages.retryRead}</button>
                            )}
                            {upload?.incomplete && (
                                <button type="button" className={quietButton} disabled={busy} onClick={() => void state.act("restart")}>
                                    {messages.discardJob}
                                </button>
                            )}
                            {(upload?.canReset || (!job && missing)) && (
                                <button type="button" className={quietButton} disabled={busy} onClick={state.resetJob}>{messages.newJob}</button>
                            )}
                        </div>
                    </div>
                    {upload?.incomplete && !busy && !failure && (
                        <p role="status" className="mt-3 text-sm">
                            {upload.expired ? messages.expired : messages.uploadIncomplete}
                        </p>
                    )}
                    {job?.failure && <p role="alert" className="mt-3 text-sm text-amber-800 dark:text-amber-200">{messages.failures[job.failure.code] ?? messages.operationFailed}</p>}
                </section>
            )}

            {job && job.inputIssues.length > 0 && (
                <details className={panelStyle}>
                    <summary className="cursor-pointer font-semibold">{messages.excluded} {job.inputIssues.length}</summary>
                    <ul className="mt-3 list-disc space-y-2 pl-5 text-sm">
                        {job.inputIssues.map((issue, index) => (
                            <li key={index} className="break-all">{issue.fileName} · {messages.failures[issue.code] ?? messages.operationFailed}</li>
                        ))}
                    </ul>
                </details>
            )}

            {job?.attribution && <ImageTranslationAttribution value={job.attribution} />}
            {job?.status === "READY" && (
                <ImageTranslationPageSelection
                    key={job.jobId}
                    job={job}
                    sessionId={sessionId}
                    messages={messages}
                    busy={busy}
                    onStart={(pageIds) => void state.act("start", { pageIds, revision: job.revision })}
                />
            )}
            {hasReader && (
                <ImageTranslationJobReader
                    key={job.jobId}
                    job={job}
                    sessionId={sessionId}
                    messages={messages}
                    busy={busy}
                    onRetry={(pageIds) => void state.act("retry", { pageIds, revision: job.revision })}
                />
            )}
        </main>
    );
}
