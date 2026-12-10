"use client";

import { CheckCircle2, Circle } from "lucide-react";
import { useTranslations } from "next-intl";

import type {
    SpeakingEvaluationEligibility,
    SpeakingPracticeMode,
} from "@/types/language-learning/speaking";

/** 練習モードとサーバーの評価条件から、必要な発話数・時間・認識率の進捗を表示する。充足の判定には丸め前の値を使う。 */
export function SpeakingEvaluationProgress({
    eligibility,
    practiceMode,
}: {
    eligibility: SpeakingEvaluationEligibility;
    practiceMode: SpeakingPracticeMode;
}) {
    const t = useTranslations("LanguageLearning.speaking.session.eligibility");

    // 表示用の割合を計算し、閾値の比較は元の値で行うことで丸めによる誤判定を避ける。
    const sttRatioPercent = eligibility.validSttTurnRatio * 100;
    const requiredSttRatioPercent = eligibility.requiredSttTurnRatio * 100;

    // 発話数または問題数を先頭にし、時間の条件がある場合だけ入力秒数を表示する。
    const items = [
        {
            key: "turns",
            complete:
                eligibility.validUserTurns >= eligibility.requiredUserTurns,
            value: t(
                practiceMode === "READ_ALOUD"
                    ? "readAloudItemsValue"
                    : "turnsValue",
                {
                    current: eligibility.validUserTurns,
                    required: eligibility.requiredUserTurns,
                },
            ),
        },
        ...(eligibility.requiredUserSpeechSeconds > 0
            ? [
                {
                    key: "duration",
                    complete:
                        eligibility.validUserSpeechSeconds >=
                        eligibility.requiredUserSpeechSeconds,
                    value: t("durationValue", {
                        current: Math.floor(
                            eligibility.validUserSpeechSeconds,
                        ),
                        required: Math.floor(
                            eligibility.requiredUserSpeechSeconds,
                        ),
                    }),
                },
            ]
            : []),
        {
            key: "stt",
            complete:
                eligibility.validSttTurnRatio >=
                eligibility.requiredSttTurnRatio,
            value: t("sttValue", {
                current: Math.round(sttRatioPercent),
                required: Math.round(requiredSttRatioPercent),
            }),
        },
    ];

    return (
        <section className="rounded-2xl border border-slate-200 bg-white/90 p-4 dark:border-white/10 dark:bg-slate-900/75">
            <h2 className="text-sm font-black text-slate-900 dark:text-white">
                {t("title")}
            </h2>
            <div
                className={`mt-3 grid gap-2 ${practiceMode === "READ_ALOUD"
                        ? "sm:grid-cols-2"
                        : "sm:grid-cols-3"
                    }`}
            >
                {items.map((item) => {
                    const Icon = item.complete ? CheckCircle2 : Circle;
                    return (
                        <div
                            key={item.key}
                            className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2.5 dark:bg-white/5"
                        >
                            <Icon
                                className={
                                    item.complete
                                        ? "h-4 w-4 text-emerald-500"
                                        : "h-4 w-4 text-slate-300 dark:text-slate-600"
                                }
                                aria-hidden="true"
                            />
                            <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                                {item.value}
                            </span>
                        </div>
                    );
                })}
            </div>
        </section>
    );
}
