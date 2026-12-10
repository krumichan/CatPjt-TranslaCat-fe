"use client";

import { useTranslations } from "next-intl";
import type { SpeakingMetricType } from "@/types/language-learning/speaking";

/** 評価時点の根拠ポリシー、観測範囲、読み上げの注意事項を表示する。ポリシー不明の過去結果は案内を省く。 */
export function SpeakingEvidenceNotice({ evidence, readAloud = false }: {
    evidence: {
        evidencePolicyVersion?: string | null;
        evidenceSource?: string | null;
        evaluatedAxes?: SpeakingMetricType[] | null;
        evaluationCoverage?: number | null;
    };
    readAloud?: boolean;
}) {
    const t = useTranslations("LanguageLearning.speaking.evaluation");

    // ポリシーの記録がある評価だけ表示し、過去の結果に現在の分類を付け直さない。
    if (!evidence.evidencePolicyVersion) return null;
    return (
        <aside data-testid="speaking-evidence-policy" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-100">
            <h3 className="font-black">{t("evidencePolicyTitle")}</h3>
            {evidence.evidenceSource === "TRANSCRIPT_OBSERVATION" && <p>{t("transcriptOnlyNotice")}</p>}
            {readAloud && <p>{t("readAloudScriptAccuracyNotice")}</p>}
            {evidence.evaluationCoverage != null && (
                <p className="mt-2 font-bold">{t("evaluatedAxesCoverage", {
                    count: evidence.evaluatedAxes?.length ?? 0,
                    coverage: Math.round(evidence.evaluationCoverage * 100),
                })}</p>
            )}
            {!!evidence.evaluatedAxes?.length && <p>{evidence.evaluatedAxes.map((axis) => t(`metrics.${axis}`)).join(" · ")}</p>}
            <p className="mt-2 text-xs">{t("evidencePolicyVersion", { version: evidence.evidencePolicyVersion })}</p>
            <p className="text-xs">{t("scoreComparisonNotice")}</p>
        </aside>
    );
}
