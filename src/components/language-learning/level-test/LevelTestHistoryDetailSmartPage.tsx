"use client";

import { useTranslations } from "next-intl";

import { LanguageLearningStateCard } from "@/components/language-learning/common/LanguageLearningStateCard";
import { LanguageLearningPageLayout } from "@/components/language-learning/layout/LanguageLearningPageLayout";
import { LevelTestHistoryDetailView } from "@/components/language-learning/level-test/LevelTestHistoryDetailView";
import { useLevelTestHistoryDetailController } from "@/hooks/language-learning/useLevelTestHistoryController";

interface LevelTestHistoryDetailSmartPageProps {
    sessionId: number;
}

/** 指定セッションの詳細を取得する。結果が読めたときだけ、回答・評価と音声の表示を詳細ビューに渡す。 */
export function LevelTestHistoryDetailSmartPage({ sessionId }: LevelTestHistoryDetailSmartPageProps) {
    const t = useTranslations("LanguageLearning.levelTest.history");
    const common = useTranslations("LanguageLearning.common");
    const controller = useLevelTestHistoryDetailController(sessionId);

    // 送られたセッション ID の取得状態をもとに、読み込み・再試行・詳細の順で分岐する。
    const content = controller.isLoading ? (
        <LanguageLearningStateCard
            variant="loading"
            title={common("loadingTitle")}
            message={t("loading")}
        />
    ) : controller.loadError || !controller.detail ? (
        <LanguageLearningStateCard
            variant="error"
            title={common("loadFailedTitle")}
            message={t("loadFailed")}
            actionLabel={common("retry")}
            onAction={() => void controller.reload()}
        />
    ) : (
        <LevelTestHistoryDetailView detail={controller.detail} />
    );

    return (
        <LanguageLearningPageLayout guideTopic="language-learning/level-test"
            title={t("detailTitle")}
            description={t("detailDescription")}
        >
            {content}
        </LanguageLearningPageLayout>
    );
}
