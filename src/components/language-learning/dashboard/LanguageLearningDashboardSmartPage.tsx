"use client";

import { useEffect } from "react";

import { useTranslations } from "next-intl";

import { LanguageLearningOnboardingCard } from "@/components/language-learning/common/LanguageLearningOnboardingCard";
import { LanguageLearningStateCard } from "@/components/language-learning/common/LanguageLearningStateCard";
import { LanguageLearningDashboardView } from "@/components/language-learning/dashboard/LanguageLearningDashboardView";
import { LanguageLearningPageLayout } from "@/components/language-learning/layout/LanguageLearningPageLayout";
import { useLanguageLearningDashboardPageController } from "@/hooks/language-learning/useLanguageLearningDashboardPageController";

/**
 * 学習設定とレベルテストの状態を先に確認し、条件を満たしたときにダッシュボードを表示する。
 * プロフィールへの直リンクでは必要なデータが揃ってから対象へスクロールする。
 */
export function LanguageLearningDashboardSmartPage() {
    const t = useTranslations("LanguageLearning.dashboard");
    const common = useTranslations("LanguageLearning.common");
    const controller = useLanguageLearningDashboardPageController();

    // ローディング中は描画されていないことがあるため、プロフィールと概要が揃ってから移動する。
    useEffect(() => {
        if (
            controller.isLoadingData ||
            !controller.dashboard ||
            controller.isLoadingProfile
        ) return;
        if (window.location.hash !== "#learning-profile") return;

        const frame = window.requestAnimationFrame(() => {
            document.getElementById("learning-profile")?.scrollIntoView({
                behavior: "smooth",
                block: "start",
            });
        });

        return () => window.cancelAnimationFrame(frame);
    }, [controller.dashboard, controller.isLoadingData, controller.isLoadingProfile]);

    // 入場条件を先に処理し、セットアップ画面とダッシュボード用データの失敗を区別する。
    const content = (() => {
        if (controller.entry.isLoading) {
            return <LanguageLearningStateCard variant="loading" title={common("loadingTitle")} message={t("loading")} />;
        }
        if (controller.entry.settingError || controller.entry.levelStatusError) {
            return <LanguageLearningStateCard variant="error" title={common("loadFailedTitle")} message={t("loadFailed")} actionLabel={common("retry")} onAction={() => void controller.entry.reload()} />;
        }
        if (!controller.entry.setting?.configured) return <LanguageLearningOnboardingCard mode="SETTING" />;
        if (controller.entry.levelStatus?.profileState === "LEVEL_TEST_REQUIRED") return <LanguageLearningOnboardingCard mode="LEVEL_TEST" />;

        // 設定とテストの確認後は、概要データだけを対象とする読み込み・再取得を使う。
        if (controller.isLoadingData) {
            return <LanguageLearningStateCard variant="loading" title={common("loadingTitle")} message={t("loadingData")} />;
        }
        if (controller.loadError || !controller.dashboard) {
            return <LanguageLearningStateCard variant="error" title={common("loadFailedTitle")} message={t("loadFailed")} actionLabel={common("retry")} onAction={() => void controller.reloadData()} />;
        }

        return (
            <LanguageLearningDashboardView
                dashboard={controller.dashboard}
                profile={controller.profile}
                levelStatus={controller.entry.levelStatus}
                latestLevelTest={controller.latestLevelTest}
                isLoadingProfile={controller.isLoadingProfile}
                profileLoadError={controller.profileLoadError}
                recheckRecommended={controller.entry.levelStatus?.recheckRecommended ?? false}
                period={controller.period}
                source={controller.source}
                dismissingId={controller.dismissingId}
                onPeriodChange={controller.setPeriod}
                onSourceChange={controller.setSource}
                onDismissRecommendation={(id) => void controller.dismissRecommendation(id)}
                onRetryProfile={() => void controller.reloadProfile()}
            />
        );
    })();

    return <LanguageLearningPageLayout guideTopic="language-learning" title={t("title")} description={t("description")}>{content}</LanguageLearningPageLayout>;
}
