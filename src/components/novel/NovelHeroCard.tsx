"use client";

import { NovelDetail } from "@/services/novelService";
import { BookOpen } from "lucide-react";
import NovelBilingualField from "@/components/novel/NovelBilingualField";
import type { NovelTargetLanguage } from "@/features/novel/translationLanguage";
import { novelUiText } from "@/features/novel/uiText";

interface Props {
    novelInfo: NovelDetail;
    locale: string;
    targetLanguage?: NovelTargetLanguage;
}

/** 응답에 포함된 제목과 작가만 표지에 노출하고, 줄거리에는 루비와 선택한 번역을 보존한다. */
export const NovelHeroCard = ({ novelInfo, locale, targetLanguage = "ko" }: Props) => (
    <article className="overflow-hidden rounded-3xl border border-slate-200 bg-white text-slate-900 shadow-sm dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100">
        {/* 상세 응답에 없는 단편·연재 값은 추측하지 않고 제목과 작가를 분리한다. */}
        <header className="relative isolate overflow-hidden bg-gradient-to-br from-[#202454] via-[#313576] to-[#6d65b0] px-5 pt-6 pb-14 text-white sm:px-7 sm:pt-8 sm:pb-20">
            {/* 작품별 표지로 오인하지 않도록 모든 작품에서 같은 밤하늘 장식을 사용한다. */}
            <svg aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 w-full" viewBox="0 0 480 104" fill="none">
                <circle cx="421" cy="57" r="27" fill="#f9dfb1" />
                <circle cx="421" cy="57" r="36" stroke="#f9dfb1" strokeOpacity=".22" />
                <path d="M0 85 Q70 55 130 78 T266 75 Q307 56 371 71 L430 58 480 60V104H0Z" fill="#494c92" />
                <path d="M0 77 Q84 65 192 91 T345 91 L407 71 480 88V104H0Z" fill="#303465" />
                <path d="M0 98 Q142 68 260 98 Q368 99 480 67V104H0Z" fill="#1c214b" />
                <path d="M328 32h8m-4-4v8M370 17h5m-2.5-2.5v5M454 23h5m-2.5-2.5v5" stroke="#fff4d5" strokeLinecap="round" />
            </svg>
            <p className="mb-3 flex items-center gap-2 text-xs font-semibold text-indigo-100">
                <BookOpen size={17} aria-hidden="true" />{novelUiText(locale).workInfo}
            </p>
            <h1 className="text-xl leading-relaxed font-bold tracking-tight [overflow-wrap:anywhere] md:text-3xl"><NovelBilingualField value={novelInfo.title} locale={locale} targetLanguage={targetLanguage} /></h1>
            <div className="mt-4 max-w-[70%] text-sm leading-6 text-indigo-100 [overflow-wrap:anywhere]">
                <span className="sr-only">{novelUiText(locale).author}</span>
                <NovelBilingualField value={novelInfo.author} locale={locale} targetLanguage={targetLanguage} />
            </div>
        </header>
        <section aria-label={novelUiText(locale).synopsis} className="px-5 py-5 [overflow-wrap:anywhere] sm:px-7 sm:py-6">
            <h2 className="mb-3 text-sm font-black text-slate-700 dark:text-zinc-200">{novelUiText(locale).synopsis}</h2>
            <div className="min-w-0 text-[0.95rem] leading-[1.9] text-slate-700 dark:text-zinc-200"><NovelBilingualField value={novelInfo.synopsis} locale={locale} targetLanguage={targetLanguage} showPendingTranslation /></div>
        </section>
    </article>
);
