"use client";

import { ArrowRight, RotateCcw } from "lucide-react";
import { useTranslations } from "next-intl";

import { GuideHelpLink } from "@/components/common/GuideHelpLink";
import { LearningMyPageCard, learningMyPageActionClass } from "@/components/language-learning/settings/LearningMyPageCard";
import { Link } from "@/navigation";
import type { LevelTestStatus } from "@/types/language-learning/level";

/** 初回測定の有無に合わせて、共通のレベルテスト入口に案内する。 */
export function LevelRecheckSection({ status }: { status: LevelTestStatus | null }) {
    const t = useTranslations("LanguageLearning.settings.recheck");
    const myPage = useTranslations("LanguageLearning.settings.myPage");
    const completed = status?.initialLevelTestCompleted;

    return (
        <LearningMyPageCard title={t("title")} icon={RotateCcw}
            description={completed ? t("description") : myPage("measureDescription")}
            help={<GuideHelpLink topic="language-learning/level-test" className="shrink-0" />}
            action={
                <Link href="/language-learning/level-test" className={learningMyPageActionClass}>
                    {completed ? t("action") : myPage("measureAction")}
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
            }
        >
            {status?.recheckRecommended && (
                <p className="text-sm font-bold text-amber-700 dark:text-amber-300">{t("recommended")}</p>
            )}
        </LearningMyPageCard>
    );
}
