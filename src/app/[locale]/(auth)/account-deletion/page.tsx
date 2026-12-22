import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import AccountDeletionPage from "@/components/auth/AccountDeletionPage";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/** 로그인 전에도 경로의 언어로 제목을 제공하고 비공개 페이지의 검색·참조 정책을 유지한다. */
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
    const { locale } = await params;
    const t = await getTranslations({ locale, namespace: "Auth.deletion" });

    return {
        title: `TranslaCat · ${t("title")}`,
        referrer: "no-referrer",
        robots: { index: false, follow: false },
    };
}

export default function Page() {
    return <Suspense><AccountDeletionPage /></Suspense>;
}
