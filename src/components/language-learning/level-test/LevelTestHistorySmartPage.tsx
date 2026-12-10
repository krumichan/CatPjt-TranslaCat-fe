"use client";

import { useTranslations } from "next-intl";

import { LanguageLearningStateCard } from "@/components/language-learning/common/LanguageLearningStateCard";
import { LanguageLearningPageLayout } from "@/components/language-learning/layout/LanguageLearningPageLayout";
import { LevelTestHistoryView } from "@/components/language-learning/level-test/LevelTestHistoryView";
import { useLevelTestHistoryController } from "@/hooks/language-learning/useLevelTestHistoryController";

/** 過去のテストと自己選択の一覧を読み込む。失敗時は一覧の空状態と区別して再取得できるようにする。 */
export function LevelTestHistorySmartPage() {
    const t = useTranslations("LanguageLearning.levelTest.history");
    const common = useTranslations("LanguageLearning.common");
    const controller = useLevelTestHistoryController();

    // 取得の状態を先に判定し、通信エラーを空の履歴として表示しない。
    const content = controller.isLoading ? (
        <LanguageLearningStateCard
            variant="loading"
            title={common("loadingTitle")}
            message={t("loading")}
        />
    ) : controller.loadError ? (
        <LanguageLearningStateCard
            variant="error"
            title={common("loadFailedTitle")}
            message={t("loadFailed")}
            actionLabel={common("retry")}
            onAction={() => void controller.reload()}
        />
    ) : (
        <LevelTestHistoryView controller={controller} />
    );

    return (
        <LanguageLearningPageLayout guideTopic="language-learning/level-test" title={t("title")} description={t("description")}>
            {content}
        </LanguageLearningPageLayout>
    );
}
