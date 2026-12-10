"use client";

import { CircleHelp } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { getGuideHelpTarget, type GuideHelpTopic } from "@/lib/docs/guideHelp";
import { cn } from "@/lib/utils";

export type { GuideHelpTopic } from "@/lib/docs/guideHelp";
export type GuideTopic = GuideHelpTopic;

type GuideHelpLinkProps = {
    topic: GuideHelpTopic;
    variant?: "icon" | "text";
    className?: string;
};

/** 현재 언어에서 `topic`에 해당하는 가이드와 접근성 이름을 선택한다. 링크를 누르면 작성 중인 화면을 유지한 채 가이드를 새 탭에 연다. */
export function GuideHelpLink({
    topic,
    variant = "icon",
    className,
}: GuideHelpLinkProps) {
    const locale = useLocale();
    const t = useTranslations("Common.guideHelp");

    // 링크 목적지와 접근성 이름을 같은 언어의 가이드에서 가져온다.
    const target = getGuideHelpTarget(topic, locale);
    const accessibleLabel = t("open", { topic: target.title });

    // 새 탭의 일반 링크로 열어 작성 중인 폼과 현재 서비스 화면을 유지한다.
    return (
        <a
            href={target.href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={accessibleLabel}
            title={accessibleLabel}
            data-guide-topic={topic}
            className={cn(
                "inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl text-sm font-semibold text-slate-500 transition",
                "hover:bg-orange-50 hover:text-orange-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500",
                "dark:text-slate-300 dark:hover:bg-orange-500/10 dark:hover:text-orange-300",
                variant === "icon" ? "w-11" : "px-3",
                className,
            )}
        >
            <CircleHelp className="h-[18px] w-[18px]" aria-hidden="true" />
            {variant === "text" && <span>{t("label")}</span>}
        </a>
    );
}
