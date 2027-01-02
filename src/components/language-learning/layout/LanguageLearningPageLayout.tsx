import type { ReactNode } from "react";

import type { GuideHelpTopic } from "@/components/common/GuideHelpLink";
import { LanguageLearningHero } from "@/components/language-learning/layout/LanguageLearningHero";
import { LanguageLearningTabNavigation } from "@/components/language-learning/layout/LanguageLearningTabNavigation";

interface LanguageLearningPageLayoutProps {
    title: string;
    description: string;
    children: ReactNode;
    eyebrow?: string;
    compactOnMobile?: boolean;
    guideTopic?: GuideHelpTopic;
}

/** 학습 페이지의 제목·고정 메뉴·본문을 조립한다. 작은 화면에서 제목을 숨길지 여부는 호출자가 결정한다. */
export function LanguageLearningPageLayout({
    title,
    description,
    children,
    eyebrow,
    compactOnMobile = false,
    guideTopic,
}: LanguageLearningPageLayoutProps) {
    return (
        <main className={`b-study-shell min-h-screen bg-slate-50 px-4 pb-12 pt-24 dark:bg-slate-950 sm:px-6 lg:px-8 ${compactOnMobile ? "pb-28 pt-[76px] xl:pb-12 xl:pt-24" : ""}`}>
            <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
                <div className={compactOnMobile ? "hidden xl:block" : ""}>
                    <LanguageLearningHero
                        title={title}
                        description={description}
                        eyebrow={eyebrow}
                        guideTopic={guideTopic}
                    />
                </div>

                {/* 공통 헤더(60px) 아래에 메뉴만 고정하고 제목과 본문은 계속 스크롤한다. */}
                <div className={`sticky top-15 z-30 ${compactOnMobile ? "hidden xl:block" : ""}`}>
                    <LanguageLearningTabNavigation />
                </div>

                <section className="min-w-0">
                    {children}
                </section>
            </div>
        </main>
    );
}
