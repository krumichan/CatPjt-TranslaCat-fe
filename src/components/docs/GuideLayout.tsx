import { MascotPlayer } from "@/components/service-select/MascotPlayer";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { BookOpen, LogIn } from "lucide-react";
import { DocsLayout } from "fumadocs-ui/layouts/docs";
import { RootProvider } from "fumadocs-ui/provider/next";
import { i18nProvider } from "fumadocs-ui/i18n";

import BrandWordmark from "@/components/layout/BrandWordmark";
import { guideTranslations, isGuideLocale } from "@/lib/docs/i18n";
import { guideSource } from "@/lib/docs/source";

/** 지원 문서 언어에 맞는 목차와 검색·앱 링크를 제공하고, 지원하지 않는 언어는 404로 처리한다. */
export default async function GuideLayout({
    children,
    params,
}: {
    children: ReactNode;
    params: Promise<{ locale: string }>;
}) {
    // 문서 언어를 확인하고 해당 언어의 메뉴와 서비스 연결을 준비한다.
    const { locale } = await params;
    if (!isGuideLocale(locale)) {
        notFound();
    }

    // 문서와 서비스가 공유하는 언어별 주소를 사용해 홈과 로그인 링크를 같은 언어로 연결한다.
    const labels = {
        ko: {
            home: "서비스 홈",
            login: "로그인",
            title: "TranslaCat 사용 가이드",
            subtitle: "처음 만나는 TranslaCat, 차근차근 함께해요.",
            playCat: "고양이 움직이기",
            stopCat: "고양이 멈추기",
            appLocale: "ko",
        },
        ja: {
            home: "サービスホーム",
            login: "ログイン",
            title: "TranslaCat 使い方ガイド",
            subtitle: "初めてのTranslaCatを、一歩ずつ。",
            playCat: "猫を動かす",
            stopCat: "猫を止める",
            appLocale: "ja",
        },
        en: {
            home: "Service home",
            login: "Sign in",
            title: "TranslaCat user guide",
            subtitle: "Get to know TranslaCat, one task at a time.",
            playCat: "Animate cat",
            stopCat: "Stop animation",
            appLocale: "en",
        },
    }[locale];

    // 공개 문서에는 기존 앱 테마를 재사용하고 문서 검색·언어 선택만 추가한다.
    return (
        <RootProvider
            i18n={i18nProvider(guideTranslations, locale)}
            theme={{ enabled: false }}
            search={{ options: { api: "/api/guides/search" } }}
        >
            <DocsLayout
                tree={guideSource.getPageTree(locale)}
                i18n
                nav={{
                    url: `/${locale}/guides`,
                    title: (
                        <span className="flex items-center gap-3">
                            <BrandWordmark className="w-36" alt="TranslaCat" />
                            <span className="rounded-full border border-fd-primary/20 bg-fd-primary/8 px-2.5 py-1 text-[10px] font-semibold tracking-wider text-fd-primary">
                                GUIDE
                            </span>
                        </span>
                    ),
                }}
                links={[
                    {
                        text: labels.home,
                        url: `/${labels.appLocale}`,
                        active: "none",
                    },
                    {
                        type: "button",
                        text: labels.login,
                        icon: <LogIn className="size-4" />,
                        url: `/${labels.appLocale}/login`,
                        active: "none",
                    },
                ]}
                sidebar={{
                    banner: (
                        <div key="guide-banner" className="mx-2 mb-3 rounded-xl border border-fd-border bg-fd-card px-3 py-3">
                            <MascotPlayer scene="guide" interactive className="mb-2 h-25 w-full"
                                playLabel={labels.playCat} stopLabel={labels.stopCat} />
                            <p className="flex items-center gap-2 text-sm font-semibold">
                                <BookOpen className="size-4 text-fd-primary" />
                                {labels.title}
                            </p>
                            <p className="mt-1.5 text-xs leading-5 text-fd-muted-foreground">
                                {labels.subtitle}
                            </p>
                        </div>
                    ),
                }}
                containerProps={{ className: "tc-docs" }}
            >
                {children}
            </DocsLayout>
        </RootProvider>
    );
}
