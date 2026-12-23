"use client";

import { useEffect, useState } from "react";
import type { WordbookEntry, WordbookPage } from "@/features/camera-translation/model";
import { apiClient } from "@/lib/apiClient";
import { Link } from "@/navigation";

type NovelTitles = Record<string, { work?: string; episode?: string }>;

// 문장 인덱스는 원문으로 돌아갈 때만 사용한다. 동일 회차의 제목은 한 번만 요청한다.
function novelOrigin(entry: WordbookEntry) {
    if (entry.sourceKind !== "NOVEL" || !entry.sourceLabel) return null;
    const parts = /^(syosetu|syosyetu|kakuyomu)\/([a-zA-Z0-9_-]+)\/([a-zA-Z0-9_-]+)\/(\d+)$/.exec(entry.sourceLabel);
    if (!parts) return null;
    const [, platform, work, episode, index] = parts;
    return { platform, work, episode, index, key: [platform, work, episode].join("/") };
}

// 단어장 내용부터 표시한다. 출처 조회 실패나 세션 전환이 저장된 표현의 표시를 막지 않게 한다.
export function useNovelTitles(page: WordbookPage | null, sessionId: string) {
    const [cache, setCache] = useState<{ owner: string; titles: NovelTitles }>({ owner: "", titles: {} });
    const titles = cache.owner === sessionId ? cache.titles : {};

    useEffect(() => {
        if (!page?.items.length) return;
        const controller = new AbortController();
        const known = cache.owner === sessionId ? cache.titles : {};
        const keys = new Set<string>();
        for (const entry of page.items) {
            const origin = novelOrigin(entry);
            if (origin && !Object.hasOwn(known, origin.key)) keys.add(origin.key);
        }
        if (!keys.size) return;

        // 한 번에 최대 30개를 요청하고, 사용자가 단어장을 떠나면 후속 요청도 중단한다.
        async function fetchTitles() {
            const pending = Array.from(keys);
            const found: NovelTitles = {};
            while (pending.length && !controller.signal.aborted) {
                const batch = pending.splice(0, 30);
                const response = await apiClient("/novel/wordbook/origins", {
                    method: "POST", cache: "no-store", body: JSON.stringify(batch),
                    signal: AbortSignal.any([controller.signal, AbortSignal.timeout(6000)]),
                }, sessionId);
                if (!response.ok) return;
                const { body } = await response.json();
                for (const key of batch) {
                    const value = body?.[key];
                    found[key] = {
                        work: typeof value?.work === "string" ? value.work.trim() : "",
                        episode: typeof value?.episode === "string" ? value.episode.trim() : "",
                    };
                }
            }
            if (!controller.signal.aborted) setCache({ owner: sessionId, titles: { ...known, ...found } });
        }
        void fetchTitles().catch(() => { /* 제목을 읽지 못해도 원문 링크는 유지한다. */ });
        return () => controller.abort();
    }, [page, sessionId, cache]);

    return titles;
}

// 원문 제목만 표시한다. 식별자는 검증한 링크 주소 안에만 남긴다.
export function NovelOrigin({ entry, titles }: { entry: WordbookEntry; titles: NovelTitles }) {
    const origin = novelOrigin(entry);
    if (!origin) return null;
    const { platform, work, episode, index, key } = origin;
    const name = platform === "kakuyomu" ? "カクヨム" : "小説家になろう";
    const title = titles[key];
    const caption = [...new Set([title?.work, title?.episode].filter(Boolean))].join(" · ");
    return <Link locale="learning" lang="ja" className="inline-block max-w-full wrap-anywhere text-sm text-indigo-600 underline underline-offset-2 dark:text-indigo-300"
        href={`/novel/${platform}/novels/${work}/episode/${episode}#source-${index}`}>
        {caption || name} ↗
    </Link>;
}
