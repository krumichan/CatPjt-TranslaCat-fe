import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { DocsBody, DocsDescription, DocsPage, DocsTitle } from "fumadocs-ui/page";
import { Lightbox } from "fumadocs-ui/components/image-zoom";

import { GuideIndex } from "./GuideIndex";
import { getGuideMDXComponents } from "@/components/docs/mdx";
import { isGuideLocale } from "@/lib/docs/i18n";
import { GuideWalkthrough, type GuideTour } from "@/components/docs/GuideWalkthrough";
import koTours from "@/components/docs/tours/ko.json";
import jaTours from "@/components/docs/tours/ja.json";
import enTours from "@/components/docs/tours/en.json";
import { guideSource } from "@/lib/docs/source";

// 요청한 언어와 페이지의 절차만 클라이언트에 전달한다.
const toursByLanguage: Record<string, Record<string, GuideTour[]>> = { ko: koTours, ja: jaTours, en: enTours };

type GuidePageProps = {
    params: Promise<{ locale: string; slug?: string[] }>;
};

/** 현재 가이드의 제목·공유 정보와 언어별 주소를 반환한다. 지원하지 않는 언어나 없는 문서는 404로 처리한다. */
export async function generateMetadata({ params }: GuidePageProps): Promise<Metadata> {
    const { locale, slug } = await params;
    // 현재 문서가 있어야 검색·공유 주소를 제공할 수 있으므로 언어와 문서를 먼저 확인한다.
    const page =
        isGuideLocale(locale) ? guideSource.getPage(slug, locale) : undefined;
    if (!page) {
        notFound();
    }

    // 같은 문서의 세 언어 주소를 검색 엔진과 공유 미리보기에 알려준다.
    const suffix = slug?.length ? `/${slug.join("/")}` : "";
    return {
        title: `${page.data.title} | TranslaCat`,
        description: page.data.description,
        alternates: {
            canonical: page.url,
            languages: {
                ko: `/ko/guides${suffix}`,
                ja: `/ja/guides${suffix}`,
                en: `/en/guides${suffix}`,
            },
        },
        openGraph: {
            title: `${page.data.title} | TranslaCat`,
            description: page.data.description,
            url: page.url,
            locale: { ko: "ko_KR", ja: "ja_JP", en: "en_US" }[locale],
            type: "article",
        },
    };
}

/** 가이드 언어와 경로를 확인해 해당 MDX 본문·목차를 렌더링하고, 유효하지 않은 경로는 404로 처리한다. */
export default async function GuidePage({ params }: GuidePageProps) {
    const { locale, slug } = await params;
    if (!isGuideLocale(locale)) {
        notFound();
    }

    // 영문 문서는 next-intl 앱 메시지를 요청하지 않는 독립 루트에서 제공한다.
    if (locale !== "en") {
        setRequestLocale(locale);
    }

    const page = guideSource.getPage(slug, locale);
    if (!page) {
        notFound();
    }

    // 찾은 본문에 가이드 전용 MDX 렌더러를 연결하고 이미지는 확대해서 볼 수 있게 한다.
    const Content = page.data.body;
    const path = slug?.join("/") ?? "";
    const tours = toursByLanguage[locale]?.[path];

    return (
        <DocsPage toc={page.data.toc}>
            <p className="mb-3 text-xs font-semibold tracking-[0.18em] text-fd-primary">
                TRANSLACAT GUIDE
            </p>
            <DocsTitle>{page.data.title}</DocsTitle>
            <DocsDescription>{page.data.description}</DocsDescription>
            {!path && (
                <GuideIndex locale={locale} items={guideSource.getPages(locale)
                    .filter((entry) => entry.url !== page.url)
                    .map(({ data, url }) => ({ title: data.title, description: data.description, url }))} />
            )}
            {tours?.length ? (
                <GuideWalkthrough key={locale + "/" + path} locale={locale} tours={tours} />
            ) : null}
            <DocsBody>
                <Lightbox>
                    <Content components={getGuideMDXComponents()} />
                </Lightbox>
            </DocsBody>
        </DocsPage>
    );
}
