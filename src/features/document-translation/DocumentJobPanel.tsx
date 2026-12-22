"use client";

import { ArrowDownToLine, Clock3, FileText, RotateCcw, X } from "lucide-react";

import { Link } from "@/navigation";

import { documentErrorMessage, type DocumentTranslationCopy } from "./messages";
import { DocumentSteps } from "./DocumentSteps";
import { DOCUMENT_TRANSLATION_PATH, documentActions } from "./model";
import { DOCUMENT_PANEL, DOCUMENT_PRIMARY_BUTTON, DOCUMENT_SECONDARY_BUTTON } from "./styles";
import { useDocumentJob } from "./useDocumentJob";

type Props = { jobId: string; loginSessionId: string; copy: DocumentTranslationCopy; locale: string };

/** 서버 상태와 저장 기한에 맞는 동작만 표시한다. */
export function DocumentJobPanel({ jobId, loginSessionId, copy, locale }: Props) {
    const { job, statusError, actionError, action, now, delivery, refresh, execute, waitBeforeAction } =
        useDocumentJob(jobId, loginSessionId);
    if (!job) {
        return (
            <div className={DOCUMENT_PANEL + " space-y-4"}>
                <p role={statusError ? "alert" : "status"}>
                    {statusError ? documentErrorMessage(copy, statusError) : copy.loading}
                </p>
                {statusError && (
                    <div className="flex flex-wrap gap-2">
                        <button type="button" className={DOCUMENT_SECONDARY_BUTTON} onClick={refresh}>{copy.readAgain}</button>
                        <Link href={DOCUMENT_TRANSLATION_PATH} className={DOCUMENT_SECONDARY_BUTTON}>{copy.newDocument}</Link>
                    </div>
                )}
            </div>
        );
    }

    // 상태 응답의 시각을 기준으로 새로고침 뒤에도 대기 안내와 만료 상태를 복원한다.
    const expires = Date.parse(job.expiresAt);
    const { expired, active, canCancel, canRetry, canDownload, consumed } = documentActions(job, now, delivery);
    const elapsed = Math.max(0, Math.floor((now - Date.parse(job.createdAt)) / 1000));
    const showLongWait = active && elapsed >= 60;
    const stage = delivery === "downloaded" ? "delivered" : job.status === "SUCCEEDED" ? "receive" : "translate";
    const hasProgress = job.status === "TRANSLATING" && job.totalSegments !== null && job.totalSegments > 0;
    const actionDisabled = action !== undefined || waitBeforeAction;
    const displayLocale = locale === "learning" ? "ja" : locale;
    const expiryLabel = Number.isFinite(expires)
        ? new Intl.DateTimeFormat(displayLocale, { dateStyle: "medium", timeStyle: "short" }).format(expires)
        : null;

    return (
        <div className="space-y-4">
            <section className={DOCUMENT_PANEL + " space-y-5"} aria-label={copy.stage}>
                <div className="flex min-w-0 items-center gap-3">
                    <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-200">
                        <FileText className="size-6" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                        <h2 className="break-all text-lg font-bold text-slate-900 dark:text-slate-100">{job.fileName}</h2>
                        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                            {copy.languages[job.sourceLanguage]} → {copy.languages[job.targetLanguage]}
                            {" · "}{job.format.toUpperCase()}
                        </p>
                    </div>
                </div>
                <DocumentSteps
                    copy={copy}
                    stage={stage}
                    blocked={expired || consumed || job.status === "CANCELLED" || job.status === "FAILED"}
                />

                <div className="space-y-3 rounded-xl bg-slate-50 p-4 dark:bg-slate-950/65">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <p role="status" className="font-semibold text-slate-900 dark:text-slate-100">
                            {copy.states[expired ? "EXPIRED" : job.status]}
                        </p>
                        {active && Number.isFinite(elapsed) && (
                            <span className="inline-flex items-center gap-1 text-xs tabular-nums text-slate-600 dark:text-slate-300">
                                <Clock3 aria-hidden="true" className="size-4" />
                                {copy.elapsed} {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, "0")}
                            </span>
                        )}
                    </div>
                    {hasProgress && (
                        <label className="grid gap-2 text-sm text-slate-700 dark:text-slate-300">
                            <span>{copy.segmentProgress}{" · "}{job.completedSegments}{" / "}{job.totalSegments}</span>
                            <progress
                                className="h-2 w-full accent-blue-700"
                                value={job.completedSegments}
                                max={job.totalSegments ?? undefined}
                            />
                        </label>
                    )}
                    {showLongWait && <p className="text-sm text-slate-600 dark:text-slate-300">{copy.longerWait}</p>}
                    {job.errorCode && !expired && (
                        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
                            {documentErrorMessage(copy, job.errorCode)}
                        </p>
                    )}
                </div>

                {canDownload && <p className="text-sm font-semibold">{copy.downloadOnce}</p>}
                {expiryLabel && !expired && !consumed && delivery === "idle" && job.status !== "CANCELLED" && (
                    <p className="text-sm text-slate-600 dark:text-slate-300">
                        {copy.expires}{" · "}<time dateTime={job.expiresAt}>{expiryLabel}</time>
                        {canDownload && (
                            <span>{" · "}{copy.minutesLeft.replace("{minutes}", String(Math.ceil((expires - now) / 60_000)))}</span>
                        )}
                    </p>
                )}
                {job.warnings.length > 0 && (
                    <section className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
                        <h3 className="font-bold">{copy.warningsTitle}</h3>
                        <ul className="space-y-2">
                            {job.warnings.map((warning) => (
                                <li key={warning.code} className="break-words">
                                    {copy.warnings[warning.code]}{" ("}{warning.count}{")"}
                                    {warning.locations.length > 0 && (
                                        <p className="mt-1 text-xs">{warning.locations.join(" · ")}</p>
                                    )}
                                </li>
                            ))}
                        </ul>
                    </section>
                )}

                {statusError && (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <p role="alert" className="text-sm text-red-700 dark:text-red-300">{documentErrorMessage(copy, statusError)}</p>
                        <button type="button" className={DOCUMENT_SECONDARY_BUTTON} onClick={refresh}>{copy.readAgain}</button>
                    </div>
                )}
                {actionError && (
                    <p role="alert" className="text-sm text-red-700 dark:text-red-300">{documentErrorMessage(copy, actionError)}</p>
                )}
                {waitBeforeAction && <p role="status" className="text-sm">{copy.retryLater}</p>}
                {delivery === "checking" && !statusError && <p role="status">{copy.loading}</p>}
                {delivery === "downloaded" && <p role="status" className="text-sm text-emerald-800 dark:text-emerald-300">{copy.downloadStarted}</p>}
                {consumed && <p role="status" className="text-sm">{copy.downloadUnavailable}</p>}

                <div className="flex flex-wrap gap-2">
                    {canDownload && (
                        <button type="button" className={DOCUMENT_PRIMARY_BUTTON + " w-full"} disabled={actionDisabled} onClick={() => void execute("download")}>
                            <ArrowDownToLine className="size-4" aria-hidden="true" />
                            {action === "download" ? copy.downloading : copy.download}
                        </button>
                    )}
                    {canRetry && (
                        <button type="button" className={DOCUMENT_PRIMARY_BUTTON} disabled={actionDisabled} onClick={() => void execute("retry")}>
                            <RotateCcw className="size-4" aria-hidden="true" />
                            {action === "retry" ? copy.retrying : copy.retry}
                        </button>
                    )}
                    {canCancel && (
                        <button type="button" className={DOCUMENT_SECONDARY_BUTTON} disabled={actionDisabled} onClick={() => void execute("cancel")}>
                            <X className="size-4" aria-hidden="true" />
                            {action === "cancel" ? copy.cancelling : copy.cancel}
                        </button>
                    )}
                    {!active && action === undefined && (
                        <Link className={DOCUMENT_SECONDARY_BUTTON} href={DOCUMENT_TRANSLATION_PATH}>
                            {job.status === "CANCELLED" || consumed || expired ? copy.chooseAgain : copy.newDocument}
                        </Link>
                    )}
                </div>
            </section>
        </div>
    );
}
