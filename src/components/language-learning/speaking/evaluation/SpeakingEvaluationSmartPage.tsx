"use client";

import { useTranslations } from "next-intl";

import { LanguageLearningStateCard } from "@/components/language-learning/common/LanguageLearningStateCard";
import { LanguageLearningPageLayout } from "@/components/language-learning/layout/LanguageLearningPageLayout";
import { SpeakingReadAloudEvaluationList } from "@/components/language-learning/speaking/evaluation/SpeakingReadAloudEvaluationList";
import { SpeakingEvaluationView } from "@/components/language-learning/speaking/evaluation/SpeakingEvaluationView";
import { useSpeakingEvaluationController } from "@/hooks/language-learning/speaking/useSpeakingEvaluationController";

/** セッション ID から評価結果画面を構成する。読み込み中と取得失敗を表示し、失敗時は同じセッションの再取得を行える。 */
export function SpeakingEvaluationSmartPage({ sessionId }: { sessionId: number }) {
    const t = useTranslations("LanguageLearning.speaking.evaluation");
    const common = useTranslations("LanguageLearning.common");
    const controller = useSpeakingEvaluationController(sessionId);
    const sessionCoaching = controller.session?.session.resultKind === "SESSION_COACHING";

    // 読み込みの判定を先に行い、取得中は以前の結果や失敗表示を出さない。
    const content = controller.isLoading ? (
        <LanguageLearningStateCard variant="loading" title={common("loadingTitle")} message={t("loading")} />
    ) : controller.loadError ? (
        <LanguageLearningStateCard variant="error" title={common("loadFailedTitle")} message={t("loadFailed")} actionLabel={common("retry")} onAction={() => void controller.reload()} />
    ) : (
        <div className="space-y-6">
            <SpeakingEvaluationView controller={controller} />
            <SpeakingReadAloudEvaluationList controller={controller} />
        </div>
    );

    return (
        <LanguageLearningPageLayout guideTopic="language-learning/speaking"
            title={t(sessionCoaching ? "coaching.pageTitle" : "title")}
            description={t(sessionCoaching ? "coaching.pageDescription" : "description")}
        >
            {content}
        </LanguageLearningPageLayout>
    );
}
