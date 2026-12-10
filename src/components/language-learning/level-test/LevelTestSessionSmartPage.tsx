"use client";

import { useTranslations } from "next-intl";

import { LanguageLearningStateCard } from "@/components/language-learning/common/LanguageLearningStateCard";
import { LanguageLearningPageLayout } from "@/components/language-learning/layout/LanguageLearningPageLayout";
import { LevelTestQuestionCard } from "@/components/language-learning/level-test/LevelTestQuestionCard";
import { useLevelTestSessionController } from "@/hooks/language-learning/useLevelTestSessionController";

interface LevelTestSessionSmartPageProps {
    sessionId: number;
}

/** 指定のセッションを読み込み、現在の問題を表示する。提出後に次の問題を取得できなかった場合は専用の再取得操作を案内する。 */
export function LevelTestSessionSmartPage({ sessionId }: LevelTestSessionSmartPageProps) {
    const t = useTranslations("LanguageLearning.levelTest");
    const common = useTranslations("LanguageLearning.common");
    const controller = useLevelTestSessionController(sessionId);

    // 提出後の問題取得エラーを一般の初期ロード失敗と区別し、現在の回答をやり直さずに回復できる選択肢を表示する。
    const content = controller.isLoading ? (
        <LanguageLearningStateCard
            variant="loading"
            title={common("loadingTitle")}
            message={t("loading")}
        />
    ) : controller.answerAcceptedNextQuestionFailed ? (
        <LanguageLearningStateCard
            variant="info"
            title={t("session.nextQuestionLoadFailedTitle")}
            message={t("errors.LEVEL_TEST_NEXT_QUESTION_REFRESH_FAILED")}
            actionLabel={common("retry")}
            onAction={() => void controller.reload()}
        />
    ) : controller.loadError || !controller.session || !controller.question ? (
        <LanguageLearningStateCard
            variant="error"
            title={common("loadFailedTitle")}
            message={t("loadFailed")}
            actionLabel={common("retry")}
            onAction={() => void controller.reload()}
        />
    ) : (
        <LevelTestQuestionCard controller={controller} />
    );

    return (
        <LanguageLearningPageLayout guideTopic="language-learning/level-test"
            title={t("session.title")}
            description={t("session.description")}
        >
            {content}
        </LanguageLearningPageLayout>
    );
}
