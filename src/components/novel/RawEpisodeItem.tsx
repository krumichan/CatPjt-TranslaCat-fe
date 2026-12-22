"use client";

import { RawEpisode } from "@/services/novelService";
import { ChevronRight } from "lucide-react";
import NovelLocalizedText from "@/components/novel/NovelLocalizedText";
import type { NovelTargetLanguage } from "@/features/novel/translationLanguage";

interface ItemProps {
    episode: RawEpisode;
    onClick: () => void;
    locale: string;
    targetLanguage?: NovelTargetLanguage;
}

/** 표시용 회차 번호와 원문·번역 제목을 하나의 키보드 탐색 가능한 이동 버튼으로 제공한다. */
export const EpisodeItem = ({ episode, onClick, locale, targetLanguage = "ko" }: ItemProps) => (
    <button
        type="button"
        onClick={onClick}
        className="group flex min-h-16 w-full min-w-0 cursor-pointer items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-indigo-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-indigo-500 sm:gap-4 sm:px-5 dark:hover:bg-indigo-950/50"
    >
        <span className="grid h-9 min-w-9 shrink-0 place-items-center rounded-xl bg-indigo-50 px-2 text-xs font-bold text-indigo-700 tabular-nums dark:bg-indigo-950 dark:text-indigo-200">
            {episode.sequence}
        </span>
        <span className="min-w-0 flex-1 text-sm leading-7 font-semibold text-slate-900 [overflow-wrap:anywhere] sm:text-base dark:text-slate-100">
            <NovelLocalizedText value={episode.title} locale={locale} targetLanguage={targetLanguage} />
        </span>
        <ChevronRight aria-hidden="true" size={18} className="shrink-0 text-slate-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-200" />
    </button>
);
