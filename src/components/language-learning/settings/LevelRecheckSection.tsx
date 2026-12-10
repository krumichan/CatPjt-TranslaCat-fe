"use client";

import { ArrowRight, RotateCcw } from "lucide-react";
import { useTranslations } from "next-intl";

import { GuideHelpLink } from "@/components/common/GuideHelpLink";
import { LearningMyPageCard, learningMyPageActionClass } from "@/components/language-learning/settings/LearningMyPageCard";
import { Link } from "@/navigation";
import type { LevelTestStatus } from "@/types/language-learning/level";

/** 測定状態から初回案内または再測定案内を表示する。状態未取得時も共通のテスト入口を使う。 */
export function LevelRecheckSection({ status }: { status: LevelTestStatus | null }) {
    const t = useTranslations("LanguageLearning.settings.recheck");
    const myPage = useTranslations("LanguageLearning.settings.myPage");

    // 完了フラグで説明とリンク文言を揃え、再測定の推奨表示は別のフラグに従う。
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
