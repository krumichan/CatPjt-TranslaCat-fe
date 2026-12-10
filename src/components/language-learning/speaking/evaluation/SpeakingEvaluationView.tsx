"use client";

import { AlertTriangle, LoaderCircle, RotateCcw } from "lucide-react";
import { useTranslations } from "next-intl";

import { SpeakingEvaluationResult } from "@/components/language-learning/speaking/evaluation/SpeakingEvaluationResult";
import { SpeakingEvidenceNotice } from "@/components/language-learning/speaking/evaluation/SpeakingEvidenceNotice";
import { SpeakingCoachingResultView } from "@/components/language-learning/speaking/evaluation/SpeakingCoachingResult";
import type { SpeakingEvaluationController } from "@/hooks/language-learning/speaking/useSpeakingEvaluationController";

/** コントローラーから会話コーチングまたは採点の状態を読み、待機・失敗・根拠不足・結果を表示する。再試行はコントローラーに委ねる。 */
export function SpeakingEvaluationView({
    controller,
}: {
    controller: SpeakingEvaluationController;
}) {
    const t = useTranslations("LanguageLearning.speaking.evaluation");
    const evaluation = controller.evaluation;
    const status = evaluation?.status ?? controller.session?.session.evaluationStatus;
    const session = controller.session;

    // 会話コーチングの状態がある場合は先に表示し、採点の待機・失敗とは区別する。
    if (session?.session.resultKind === "SESSION_COACHING") {
        const resultStatus = session.session.resultStatus;
        if (resultStatus === "PENDING" || resultStatus === "RUNNING") {
            return (
                <section data-testid="speaking-coaching-pending" className="rounded-3xl border border-blue-200 bg-white p-10 text-center dark:border-blue-400/20 dark:bg-slate-900">
                    <LoaderCircle className="mx-auto h-10 w-10 animate-spin text-blue-600" aria-hidden="true" />
                    <h2 className="mt-4 text-lg font-black text-slate-900 dark:text-white">{t("coaching.pendingTitle")}</h2>
                    <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{t("coaching.pendingDescription")}</p>
                </section>
            );
        }
        if (resultStatus === "FAILED") {
            return (
                <section className="rounded-3xl border border-rose-200 bg-white p-8 text-center dark:border-rose-400/20 dark:bg-slate-900">
                    <AlertTriangle className="mx-auto h-10 w-10 text-rose-500" aria-hidden="true" />
                    <h2 className="mt-4 text-lg font-black text-slate-900 dark:text-white">{t("coaching.failedTitle")}</h2>
                    <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{t("coaching.failedDescription")}</p>
                    <button type="button" disabled={controller.isRetrying} onClick={() => void controller.retry()} className="mt-5 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-black text-white disabled:opacity-50">
                        <RotateCcw className="h-4 w-4" aria-hidden="true" />
                        {controller.isRetrying ? t("retrying") : t("coaching.retry")}
                    </button>
                </section>
            );
        }
        if (session.coachingResult) return <SpeakingCoachingResultView result={session.coachingResult} />;
    }

    // 未依頼を待機より先に表示し、評価を依頼していないセッションに進行中の表示を出さない。
    if (status === "NOT_REQUESTED") {
        return (
            <section data-testid="speaking-evaluation-not-requested" className="rounded-3xl border border-slate-200 bg-white p-8 text-center dark:border-white/10 dark:bg-slate-900">
                <h2 className="text-lg font-black text-slate-900 dark:text-white">{t("notRequestedTitle")}</h2>
                <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{t("notRequestedDescription")}</p>
            </section>
        );
    }

    if (controller.isPending) {
        return (
            <section data-testid="speaking-evaluation-pending" className="rounded-3xl border border-blue-200 bg-white p-10 text-center dark:border-blue-400/20 dark:bg-slate-900">
                <LoaderCircle className="mx-auto h-10 w-10 animate-spin text-blue-600" aria-hidden="true" />
                <h2 className="mt-4 text-lg font-black text-slate-900 dark:text-white">{t("pendingTitle")}</h2>
                <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">{t("pendingDescription")}</p>
            </section>
        );
    }

    if (status === "FAILED") {
        return (
            <section className="rounded-3xl border border-rose-200 bg-white p-8 text-center dark:border-rose-400/20 dark:bg-slate-900">
                <AlertTriangle className="mx-auto h-10 w-10 text-rose-500" aria-hidden="true" />
                <h2 className="mt-4 text-lg font-black text-slate-900 dark:text-white">{t("failedTitle")}</h2>
                <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{t("failedDescription")}</p>
                <button type="button" data-testid="speaking-evaluation-retry" disabled={controller.isRetrying} onClick={() => void controller.retry()} className="mt-5 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-black text-white disabled:opacity-50">
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    {controller.isRetrying ? t("retrying") : t("retry")}
                </button>
                {controller.retryError && <p role="alert" className="mt-3 text-sm font-bold text-rose-600">{t("retryFailed")}</p>}
            </section>
        );
    }

    if (status === "INSUFFICIENT_EVIDENCE") {
        return (
            <section data-testid="speaking-evaluation-insufficient" className="rounded-3xl border border-amber-200 bg-white p-8 text-center dark:border-amber-400/20 dark:bg-slate-900">
                <AlertTriangle className="mx-auto h-10 w-10 text-amber-500" aria-hidden="true" />
                <h2 className="mt-4 text-lg font-black text-slate-900 dark:text-white">{t("insufficientTitle")}</h2>
                <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">{t("insufficientDescription")}</p>
                {evaluation && <div className="mt-4 text-left"><SpeakingEvidenceNotice evidence={evaluation} readAloud={controller.session?.session.practiceMode === "READ_ALOUD"} /></div>}
            </section>
        );
    }

    return <SpeakingEvaluationResult controller={controller} />;
}
