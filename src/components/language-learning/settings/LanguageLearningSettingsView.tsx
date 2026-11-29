"use client";

import { useEffect, useSyncExternalStore } from "react";
import { ArrowRight, Settings2, Tags } from "lucide-react";
import { useTranslations } from "next-intl";

import { KeywordSettingsSection } from "@/components/language-learning/settings/KeywordSettingsSection";
import { LanguageLearningSettingForm } from "@/components/language-learning/settings/LanguageLearningSettingForm";
import { LearningMyPageCard, learningMyPageActionClass } from "@/components/language-learning/settings/LearningMyPageCard";
import { LearningMyPageStatus } from "@/components/language-learning/settings/LearningMyPageStatus";
import { LevelRecheckSection } from "@/components/language-learning/settings/LevelRecheckSection";
import { WebAiScheduleSettingsEntry } from "@/components/language-learning/settings/WebAiScheduleSettingsEntry";
import type { LanguageLearningSettingsPageController } from "@/hooks/language-learning/useLanguageLearningSettingsPageController";
import { useWebAiPlanPrerequisites } from "@/hooks/language-learning/useWebAiPlanPrerequisites";

/** ハッシュ移動を購読し、ブックマークとブラウザーの戻る操作を同じ表示に反映する。 */
function subscribeToHash(onChange: () => void) {
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
}

/** 編集を表示する既存のアンカーだけを復元する。 */
function getActivePanel() {
    const id = window.location.hash.slice(1);
    return id === "learning-settings" || id === "learning-keywords" ? id : null;
}

/** 概要から詳細を開き、同一ページ内の移動では編集中の入力を保持する。 */
export function LanguageLearningSettingsView({ controller }: { controller: LanguageLearningSettingsPageController }) {
    const t = useTranslations("LanguageLearning.settings.myPage");
    const prerequisites = useWebAiPlanPrerequisites();
    const activePanel = useSyncExternalStore(subscribeToHash, getActivePanel, () => null);
    const { setting, levelStatus, levelStatusError } = controller.entry;

    // データ取得後に詳細が表示されるため、直接 URL を開いたときもフォーカスとスクロールを合わせる。
    useEffect(() => {
        if (!activePanel) return;
        const panel = document.getElementById(activePanel);
        panel?.focus({ preventScroll: true });
        panel?.scrollIntoView({ block: "start" });
    }, [activePanel]);

    if (!setting) return null;

    return (
        <div className="space-y-6" data-testid="language-learning-settings">
            <LearningMyPageStatus setting={setting} level={levelStatus} levelUnavailable={Boolean(levelStatusError)} />
            <div id="my-page-actions" className="grid scroll-mt-36 gap-4 lg:grid-cols-2"
                data-testid="learning-my-page-actions">
                <LearningMyPageCard title={t("basicTitle")} description={t("basicDescription")} icon={Settings2}
                    action={
                        <a href="#learning-settings" className={learningMyPageActionClass}>
                            {t("basicAction")}<ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </a>
                    }
                />
                <LearningMyPageCard title={t("keywordsTitle")} description={t("keywordsDescription")} icon={Tags}
                    action={
                        <a href="#learning-keywords" className={learningMyPageActionClass}>
                            {t("keywordsAction")}<ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </a>
                    }
                >
                    {prerequisites.keywords && (
                        <p className="text-xs font-bold text-blue-700 dark:text-blue-300">
                            {t("keywordCount", { count: prerequisites.keywords.candidates.length })}
                        </p>
                    )}
                </LearningMyPageCard>
                <LevelRecheckSection status={levelStatus} />
                <WebAiScheduleSettingsEntry prerequisites={prerequisites} />
            </div>
            <div id="learning-settings" tabIndex={-1} hidden={activePanel !== "learning-settings"} className="scroll-mt-36">
                <LanguageLearningSettingForm
                    setting={setting}
                    controller={controller.settingForm}
                />
            </div>
            <div id="learning-keywords" tabIndex={-1} hidden={activePanel !== "learning-keywords"} className="scroll-mt-36">
                <KeywordSettingsSection manager={controller.keywordManager} />
            </div>
        </div>
    );
}
