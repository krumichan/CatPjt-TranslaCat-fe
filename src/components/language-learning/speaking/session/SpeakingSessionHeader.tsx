"use client";

import { SpeakingSessionStat } from "@/components/language-learning/speaking/session/SpeakingSessionStat";
import type { SpeakingSessionDetail } from "@/types/language-learning/speaking";
import { Clock3, MessageCircleMore, Target } from "lucide-react";
import { useTranslations } from "next-intl";

/** セッション詳細と音読の予定問題数から、課題名・進捗・利用時間を表示する。会話では発話数、音読では提出済み問題数を使う。 */
export function SpeakingSessionHeader({
    detail,
    readAloudProblemCount,
}: {
    detail: SpeakingSessionDetail;
    readAloudProblemCount: number;
}) {
    const t = useTranslations("LanguageLearning.speaking.session.header");
    const { session, dailyUsage } = detail;

    // 同じ問題に記録が複数あっても進捗は一問として数える。
    const readAloudCompletedProblems = new Set(
        detail.readAloudProblemEvaluations.map((item) => item.problemIndex),
    ).size;

    return (
        <section className="rounded-3xl border border-slate-200 bg-white/90 p-5 shadow-sm dark:border-white/10 dark:bg-slate-900/75">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0">
                    <p className="text-xs font-black uppercase tracking-[0.14em] text-blue-600 dark:text-blue-300">
                        {session.topicCategory === "KEYWORDS"
                            ? t("keywordTopic")
                            : session.topicCategory ?? t("customTopic")}
                    </p>
                    <h2 className="mt-1 truncate text-xl font-black text-slate-950 dark:text-white">
                        {session.topicTitle ?? session.customTopic ?? t("freeTalk")}
                    </h2>
                    {session.goal && (
                        <p className="mt-2 flex items-start gap-2 text-sm leading-6 text-slate-500 dark:text-slate-400">
                            <Target className="mt-1 h-4 w-4 shrink-0" aria-hidden="true" />
                            {session.goal}
                        </p>
                    )}
                </div>

                <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:min-w-107.5">
                    <SpeakingSessionStat
                        icon={MessageCircleMore}
                        label={
                            session.practiceMode === "READ_ALOUD"
                                ? t("items")
                                : t("turns")
                        }
                        value={
                            session.practiceMode === "READ_ALOUD"
                                ? `${readAloudCompletedProblems} / ${readAloudProblemCount}`
                                : `${session.completedTurns} / ${session.maxTurns}`
                        }
                    />
                    <SpeakingSessionStat icon={Clock3} label={t("sessionTime")} value={t("minutes", { value: Math.ceil(session.totalDurationSeconds / 60) })} />
                    <SpeakingSessionStat icon={Target} label={t("dailyUsage")} value={t("dailyMinutes", { used: dailyUsage.usedMinutes, limit: dailyUsage.dailySpeakingHardLimitMinutes })} />
                </dl>
            </div>
        </section>
    );
}
