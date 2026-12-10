"use client";

import { useTranslations } from "next-intl";

import { LanguageLearningOnboardingCard } from "@/components/language-learning/common/LanguageLearningOnboardingCard";
import { LanguageLearningStateCard } from "@/components/language-learning/common/LanguageLearningStateCard";
import { LanguageLearningPageLayout } from "@/components/language-learning/layout/LanguageLearningPageLayout";
import { DailyWritingTypeSelector } from "@/components/language-learning/writing/DailyWritingTypeSelector";
import { DailyWritingTypeTabs } from "@/components/language-learning/writing/DailyWritingTypeTabs";
import { DailyWritingView } from "@/components/language-learning/writing/DailyWritingView";
import { useDailyWritingPageController, type PreparedWritingSelection } from "@/hooks/language-learning/useDailyWritingPageController";

/** 自動出題リンクの対象日・形式を優先して日次作問を開く。学習設定と測定の準備を確認し、失敗時の再取得を提供する。 */
export function DailyWritingSmartPage({ prepared }: { prepared?: PreparedWritingSelection }) {
    const t = useTranslations("LanguageLearning.writing");
    const common = useTranslations("LanguageLearning.common");
    const controller = useDailyWritingPageController(prepared);

    // 設定の待機・失敗・初期案内を処理してから、対象の問題を選ぶ画面へ進める。
    const content = (() => {
        if (controller.entry.isLoading) {
            return (
                <LanguageLearningStateCard
                    variant="loading"
                    title={common("loadingTitle")}
                    message={t("loadingEntry")}
                />
            );
        }

        if (
            controller.entry.settingError ||
            controller.entry.levelStatusError
        ) {
            return (
                <LanguageLearningStateCard
                    variant="error"
                    title={common("loadFailedTitle")}
                    message={t("loadFailed")}
                    actionLabel={common("retry")}
                    onAction={() => void controller.entry.reload()}
                />
            );
        }

        if (!controller.entry.setting?.configured) {
            return <LanguageLearningOnboardingCard mode="SETTING" />;
        }

        if (
            controller.entry.levelStatus?.profileState ===
            "LEVEL_TEST_REQUIRED"
        ) {
            return <LanguageLearningOnboardingCard mode="LEVEL_TEST" />;
        }

        if (!controller.selectedWritingType) {
            return (
                <DailyWritingTypeSelector
                    onSelect={controller.selectWritingType}
                    progress={controller.writingTypeProgress}
                />
            );
        }

        // 種類を選択した後は同じタブを保ち、対象セットがまだないときだけ生成の待機や再取得を表示する。
        let selectedContent;
        if (
            !controller.dailySet &&
            (controller.isLoadingDaily || controller.isDailyGenerating)
        ) {
            selectedContent = (
                <LanguageLearningStateCard
                    variant="loading"
                    title={t("generatingTitle")}
                    message={t("generatingMessage")}
                />
            );
        } else if (!controller.dailySet) {
            selectedContent = (
                <LanguageLearningStateCard
                    variant="error"
                    title={common("loadFailedTitle")}
                    message={t("loadFailed")}
                    actionLabel={common("retry")}
                    onAction={() => void controller.reloadDaily()}
                />
            );
        } else {
            selectedContent = <DailyWritingView controller={controller} />;
        }

        return (
            <div className="space-y-5">
                <DailyWritingTypeTabs
                    selected={controller.selectedWritingType}
                    onSelect={controller.selectWritingType}
                    progress={controller.writingTypeProgress}
                />
                {selectedContent}
            </div>
        );
    })();

    return (
        <LanguageLearningPageLayout guideTopic="language-learning/writing"
            title={t("title")}
            description={t("description")}
        >
            {content}
        </LanguageLearningPageLayout>
    );
}
