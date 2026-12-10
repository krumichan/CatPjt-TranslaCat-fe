"use client";

import { useTranslations } from "next-intl";

import { LanguageLearningStateCard } from "@/components/language-learning/common/LanguageLearningStateCard";
import { LanguageLearningPageLayout } from "@/components/language-learning/layout/LanguageLearningPageLayout";
import { LevelTestResultView } from "@/components/language-learning/level-test/LevelTestResultView";
import { useLevelTestResultController } from "@/hooks/language-learning/useLevelTestResultController";

interface LevelTestResultSmartPageProps {
    sessionId: number;
}

/** 指定セッションの結果を取得して表示する。取得中や失敗時は結果カードに未取得の値を渡さず再試行を案内する。 */
export function LevelTestResultSmartPage({ sessionId }: LevelTestResultSmartPageProps) {
    const t = useTranslations("LanguageLearning.levelTest");
    const common = useTranslations("LanguageLearning.common");
    const controller = useLevelTestResultController(sessionId);

    // ロード状態を先に処理してから、取得済みの結果を詳細表示へ渡す。
    const content = controller.isLoading ? (
        <LanguageLearningStateCard
            variant="loading"
            title={common("loadingTitle")}
            message={t("loading")}
        />
    ) : controller.loadError || !controller.result ? (
        <LanguageLearningStateCard
            variant="error"
            title={common("loadFailedTitle")}
            message={t("loadFailed")}
            actionLabel={common("retry")}
            onAction={() => void controller.reload()}
        />
    ) : (
        <LevelTestResultView result={controller.result} />
    );

    return (
        <LanguageLearningPageLayout guideTopic="language-learning/level-test"
            title={t("result.title")}
            description={t("result.description")}
        >
            {content}
        </LanguageLearningPageLayout>
    );
}
