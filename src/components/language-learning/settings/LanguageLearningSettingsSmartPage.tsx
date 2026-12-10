"use client";

import { useTranslations } from "next-intl";

import { LanguageLearningStateCard } from "@/components/language-learning/common/LanguageLearningStateCard";
import { LanguageLearningPageLayout } from "@/components/language-learning/layout/LanguageLearningPageLayout";
import { LanguageLearningSettingsView } from "@/components/language-learning/settings/LanguageLearningSettingsView";
import {
    useLanguageLearningSettingsPageController,
} from "@/hooks/language-learning/useLanguageLearningSettingsPageController";

/** 学習設定ページを表示し、初回取得の待機や失敗時には再取得できる共通の状態を返す。 */
export function LanguageLearningSettingsSmartPage() {
    const t = useTranslations("LanguageLearning.settings");
    const common = useTranslations("LanguageLearning.common");
    const controller = useLanguageLearningSettingsPageController();

    // 이미 표시한 키워드는 재조회 실패에도 유지하고, 최초 조회만 페이지 전체 상태로 처리한다.
    const keywordsMissing = controller.keywordManager.data === null;
    const legacySettingsLoading =
        controller.entry.isLoading ||
        (keywordsMissing && controller.keywordManager.isLoading);
    const legacySettingsFailed = Boolean(
        controller.entry.settingError ||
        (keywordsMissing && controller.keywordManager.loadError) ||
        !controller.entry.setting,
    );

    // 待機を先に判定し、設定とキーワードの初回取得が未完了の間は失敗画面を表示しない。
    const content =
        legacySettingsLoading ? (
            <LanguageLearningStateCard
                variant="loading"
                title={common("loadingTitle")}
                message={t("loading")}
            />
        ) : legacySettingsFailed ? (
            <LanguageLearningStateCard
                variant="error"
                title={common("loadFailedTitle")}
                message={t("loadFailed")}
                actionLabel={common("retry")}
                onAction={() =>
                    void Promise.all([
                        controller.entry.reload(),
                        controller.keywordManager.refresh(),
                    ])
                }
            />
        ) : (
            <LanguageLearningSettingsView controller={controller} />
        );

    return (
        <LanguageLearningPageLayout guideTopic="language-learning/settings-history"
            title={t("title")}
            description={t("description")}
        >
            {content}
        </LanguageLearningPageLayout>
    );
}
