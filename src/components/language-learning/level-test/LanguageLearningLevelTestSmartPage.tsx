"use client";

import { useTranslations } from "next-intl";

import { LanguageLearningStateCard } from "@/components/language-learning/common/LanguageLearningStateCard";
import { LanguageLearningPageLayout } from "@/components/language-learning/layout/LanguageLearningPageLayout";
import { LanguageLearningLevelTestView } from "@/components/language-learning/level-test/LanguageLearningLevelTestView";
import {
    useLanguageLearningLevelTestController,
} from "@/hooks/language-learning/useLanguageLearningLevelTestController";

/** 現在の初回・再測定状態を取得してテスト入口を表示する。状態が取得できない場合には案内と再試行を出す。 */
export function LanguageLearningLevelTestSmartPage() {
    const t = useTranslations("LanguageLearning.levelTest");
    const common = useTranslations("LanguageLearning.common");
    const controller = useLanguageLearningLevelTestController();

    // 準備カードは状態がある場合だけ描画する。取得中と取得失敗を先に表示する。
    const content = controller.isLoading ? (
        <LanguageLearningStateCard
            variant="loading"
            title={common("loadingTitle")}
            message={t("loading")}
        />
    ) : controller.loadError || !controller.status ? (
        <LanguageLearningStateCard
            variant="error"
            title={common("loadFailedTitle")}
            message={t("loadFailed")}
            actionLabel={common("retry")}
            onAction={() => void controller.reload()}
        />
    ) : (
        <LanguageLearningLevelTestView controller={controller} />
    );

    return (
        <LanguageLearningPageLayout guideTopic="language-learning/level-test"
            title={t("title")}
            description={t("description")}
        >
            {content}
        </LanguageLearningPageLayout>
    );
}
