"use client";

import { CalendarDays } from "lucide-react";
import { useTranslations } from "next-intl";

import { LanguageLearningStateCard } from "@/components/language-learning/common/LanguageLearningStateCard";
import { ListeningHistoryDetail } from "@/components/language-learning/history/ListeningHistoryDetail";
import { PracticeHistoryDetail } from "@/components/language-learning/history/PracticeHistoryDetail";
import { LevelTestHistoryDetailView } from "@/components/language-learning/level-test/LevelTestHistoryDetailView";
import { SpeakingHistoryDetail } from "@/components/language-learning/history/SpeakingHistoryDetail";
import { UnifiedLearningHistoryList } from "@/components/language-learning/history/UnifiedLearningHistoryList";
import { WritingHistoryDetail } from "@/components/language-learning/history/WritingHistoryDetail";
import { WebAiResultDetail } from "@/components/language-learning/history/WebAiResultDetail";
import type { LearningHistoryPageController } from "@/hooks/language-learning/useLearningHistoryPageController";

/** 選択中の活動と取得状態に応じて履歴の詳細を描画する。不明な種類や取得失敗は状態カードへ渡す。 */
export function LanguageLearningHistoryView({
    controller,
}: {
    controller: LearningHistoryPageController;
}) {
    const t = useTranslations("LanguageLearning.history");
    const common = useTranslations("LanguageLearning.common");

    let detailContent;
    // 詳細の種類を解釈する前に、未選択・読込中・取得失敗を順に判定する。
    if (!controller.selectedActivityId) {
        detailContent = (
            <section className="rounded-3xl border border-slate-200 bg-white/90 p-10 text-center shadow-sm dark:border-white/10 dark:bg-slate-900/75">
                <CalendarDays
                    className="mx-auto h-10 w-10 text-slate-300"
                    aria-hidden="true"
                />
                <h2 className="mt-4 text-lg font-black text-slate-900 dark:text-white">
                    {t("empty.title")}
                </h2>
                <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                    {t("empty.description")}
                </p>
            </section>
        );
    } else if (controller.detailLoading) {
        detailContent = (
            <LanguageLearningStateCard
                variant="loading"
                title={common("loadingTitle")}
                message={t("historyLoading")}
            />
        );
    } else if (controller.detailError || !controller.detail) {
        detailContent = (
            <LanguageLearningStateCard
                variant="error"
                title={common("loadFailedTitle")}
                message={t("historyLoadFailed")}
                actionLabel={common("retry")}
                onAction={() => void controller.reloadDetail()}
            />
        );
    } else if (controller.detail.source === "WEB_AI") {
        detailContent = <WebAiResultDetail key={controller.detail.activityId} result={controller.detail.detail} onReload={controller.reloadDetail} />;
    } else if (controller.detail.source === "WRITING") {
        detailContent = (
            <WritingHistoryDetail
                history={controller.detail.detail}
                controller={controller}
            />
        );
    } else if (controller.detail.source === "SPEAKING") {
        detailContent = <SpeakingHistoryDetail detail={controller.detail.detail} />;
    } else if (controller.detail.source === "LISTENING") {
        detailContent = <ListeningHistoryDetail detail={controller.detail.detail} />;
    } else if (controller.detail.source === "READING" || controller.detail.source === "VOCABULARY") {
        detailContent = <PracticeHistoryDetail detail={controller.detail.detail} />;
    } else if (controller.detail.source === "LEVEL_TEST") {
        detailContent = (
            <LevelTestHistoryDetailView detail={controller.detail.detail} />
        );
    } else {
        detailContent = <LanguageLearningStateCard variant="error" title={common("loadFailedTitle")} message={t("historyLoadFailed")} />;
    }

    return (
        <div className="grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
            <UnifiedLearningHistoryList controller={controller} />
            <section id="learning-history-detail" tabIndex={-1} className="min-w-0">{detailContent}</section>
        </div>
    );
}
