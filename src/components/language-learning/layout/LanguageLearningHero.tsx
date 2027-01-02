"use client";

import { Mascot } from "@/components/service-select/Mascot";
import catStyles from "@/components/service-select/mascot.module.css";
import { BookOpenCheck } from "lucide-react";
import { useTranslations } from "next-intl";

import { GuideHelpLink, type GuideHelpTopic } from "@/components/common/GuideHelpLink";
import { cn } from "@/lib/utils";

interface LanguageLearningHeroProps {
    title: string;
    description: string;
    eyebrow?: string;
    guideTopic?: GuideHelpTopic;
}

/** 학습 화면 제목과 설명을 표시하고, 호출자가 도움말 주제를 넘긴 경우 제목 옆에 링크를 표시한다. */
export function LanguageLearningHero({
    title,
    description,
    eyebrow,
    guideTopic,
}: LanguageLearningHeroProps) {
    const t = useTranslations("LanguageLearning.navigation");

    return (
        <header
            data-testid="language-learning-hero"
            className={cn(
                "relative isolate flex min-h-28 flex-col justify-center overflow-hidden rounded-3xl",
                catStyles.paper, "border border-slate-200 p-5 pr-[31%] shadow-sm",
                "dark:border-white/10",
                "sm:min-h-32 sm:p-5 sm:pr-[31%]",
            )}
        >
            <Mascot scene="study" interactive className={catStyles.corner} />
            <div
                className={cn(
                    "flex items-center gap-2 text-xs font-black uppercase",
                    "tracking-[0.08em] text-blue-600 dark:text-blue-300",
                )}
            >
                <BookOpenCheck
                    className="h-4 w-4"
                    aria-hidden="true"
                />
                <span>{eyebrow ?? t("eyebrow")}</span>
            </div>

            {/* 제목과 도움말을 나란히 두고 링크는 제목 밖에서 독립적으로 연다. */}
            <div className="mt-2 flex items-center justify-between gap-1 sm:gap-3">
                <h1 className="min-w-0 text-balance text-xl font-extrabold tracking-tight text-slate-950 [overflow-wrap:anywhere] [&:lang(ko)]:break-keep dark:text-white sm:text-[1.65rem]">
                    {title}
                </h1>
                {guideTopic && <GuideHelpLink topic={guideTopic} className="shrink-0" />}
            </div>

            <p
                className={cn(
                    "mt-2 max-w-3xl text-pretty text-sm leading-6 text-slate-500 [&:lang(ko)]:break-keep",
                    "dark:text-slate-400 sm:text-base",
                )}
            >
                {description}
            </p>
        </header>
    );
}
