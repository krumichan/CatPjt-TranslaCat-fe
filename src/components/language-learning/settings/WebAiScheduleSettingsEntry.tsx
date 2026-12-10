"use client";

import { ArrowRight, CalendarDays } from "lucide-react";
import { useTranslations } from "next-intl";

import { GuideHelpLink } from "@/components/common/GuideHelpLink";
import { LearningMyPageCard, learningMyPageActionClass } from "@/components/language-learning/settings/LearningMyPageCard";
import { Link } from "@/navigation";
import { WebAiPlanPrerequisiteChecklist } from "@/components/language-learning/settings/web-ai/WebAiPlanPrerequisiteChecklist";
import type { WebAiPlanPrerequisites } from "@/hooks/language-learning/useWebAiPlanPrerequisites";

/** 두 계획 방식의 공통 준비 상태를 표시한다. 준비가 끝난 사용자에게 계획 관리 링크를 제공한다. */
export function WebAiScheduleSettingsEntry({ prerequisites }: { prerequisites: WebAiPlanPrerequisites }) {
    const t = useTranslations("LanguageLearning.settings.webAiEntry");
    const plans = useTranslations("LanguageLearning.learningPlans");
    const myPage = useTranslations("LanguageLearning.settings.myPage");

    // 준비 상태가 바뀌어도 같은 안내 문구를 유지하고 링크의 활성 여부만 바꾼다.
    const action = (
        <>
            {t("action")}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </>
    );

    return (
        <LearningMyPageCard id="automatic-practice" title={myPage("plansTitle")}
            description={plans("description")} icon={CalendarDays}
            help={<GuideHelpLink topic="language-learning/web-ai" className="shrink-0" />}
            action={prerequisites.ready ? (
                <Link href="/language-learning/settings/plans" className={learningMyPageActionClass}>{action}</Link>
            ) : (
                <button type="button" disabled aria-describedby="web-ai-setup-help" className={learningMyPageActionClass}>{action}</button>
            )}
        >
            <div id="web-ai-setup-help">
                <WebAiPlanPrerequisiteChecklist prerequisites={prerequisites} localLinks />
            </div>
        </LearningMyPageCard>
    );
}
