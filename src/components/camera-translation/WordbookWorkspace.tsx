"use client";

import { ServiceHeading } from "@/components/service-select/ServiceHeading";

import { Camera } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import { getCameraCopy } from "@/features/camera-translation/messages";
import { CAMERA_TRANSLATION_PATH, type WordbookEntry, type WordbookPage } from "@/features/camera-translation/model";
import { Link } from "@/navigation";
import { CameraRequestError, deleteWordbookEntry, readWordbook } from "@/services/camera-translation/cameraTranslationService";

import { apiClient } from "@/lib/apiClient";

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
function useNovelTitles(page: WordbookPage | null, sessionId: string) {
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
function NovelOrigin({ entry, titles }: { entry: WordbookEntry; titles: NovelTitles }) {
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

const button = "inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-50 dark:border-slate-600";

/** 현재 로그인 계정의 저장 표현을 읽고 서버 버전을 기준으로 삭제한다. */
export function WordbookWorkspace({ sessionId }: { sessionId: string }) {
    const locale = useLocale();
    const copy = getCameraCopy(locale);
    const active = useRef<AbortController | null>(null);
    const [page, setPage] = useState<WordbookPage | null>(null);
    const novelTitles = useNovelTitles(page, sessionId);
    const [working, setWorking] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const t = useTranslations("Navigation");
    const [query, setQuery] = useState("");
    const [hidden, setHidden] = useState(false);
    const [revealed, setRevealed] = useState<Set<string>>(new Set());
    const filter = query.trim().normalize("NFKC").toLowerCase();

    // 가린 상태에서는 정답 검색으로 뜻을 유추할 수 없도록 원문만 검색한다.
    const matches = page?.items.filter((entry) =>
        entry.sourceText.normalize("NFKC").toLowerCase().includes(filter)
        || (!hidden && entry.targetText.normalize("NFKC").toLowerCase().includes(filter)),
    ) ?? [];
    const loading = page === null && error === null;

    useEffect(() => {
        const controller = new AbortController();
        active.current = controller;

        // 라우트에 들어올 때 번역 화면에서 저장한 목록을 새로 읽는다.
        void readWordbook(null, { sessionId, signal: controller.signal }).then((result) => {
            if (!controller.signal.aborted) setPage(result);
        }).catch(() => {
            if (!controller.signal.aborted) setError(copy.requestError);
        }).finally(() => {
            if (active.current === controller) active.current = null;
        });

        return () => active.current?.abort();
    }, [sessionId, copy.requestError]);

    /** 계정이나 화면이 바뀌면 진행 중인 목록 요청과 삭제 결과를 버린다. */
    async function run(task: (signal: AbortSignal) => Promise<void>) {
        if (active.current) return;
        const controller = new AbortController();
        active.current = controller;
        setWorking(true);
        setError(null);
        try {
            await task(controller.signal);
        } catch (failure) {
            if (controller.signal.aborted) return;
            setError(failure instanceof CameraRequestError && failure.status === 412
                ? copy.conflict
                : copy.requestError);
        } finally {
            if (active.current === controller) active.current = null;
            if (!controller.signal.aborted) setWorking(false);
        }
    }

    /** 다음 페이지의 커서가 거절되면 한 번 첫 페이지를 읽어 목록 전체를 교체한다. */
    function load(cursor: string | null) {
        return run(async (signal) => {
            let append = Boolean(cursor);
            let next: WordbookPage;
            try {
                next = await readWordbook(cursor, { sessionId, signal });
            } catch (failure) {
                // 구버전 커서가 전환 뒤 거절되는 경우에만 원점부터 다시 읽는다.
                if (!cursor || !(failure instanceof CameraRequestError)
                    || failure.status !== 400 || failure.code !== "INVALID_INPUT") {
                    throw failure;
                }
                append = false;
                next = await readWordbook(null, { sessionId, signal });
            }

            signal.throwIfAborted();
            setPage((previous) => append && previous
                ? { ...next, items: [...previous.items, ...next.items] }
                : next);
        });
    }

    /** 보이는 표현 한 건을 사용자 확인 뒤에만 삭제한다. */
    function remove(entry: WordbookEntry) {
        if (active.current || !window.confirm(copy.confirmRemove)) return;
        return run(async (signal) => {
            await deleteWordbookEntry(entry, { sessionId, signal });
            signal.throwIfAborted();
            setPage((previous) => previous && {
                ...previous,
                items: previous.items.filter(({ id }) => id !== entry.id),
            });
        });
    }

    return (
        <main className="mx-auto w-full max-w-4xl space-y-6 px-5 pb-12 pt-20 sm:px-8">
            <ServiceHeading art="tm-cards" title={copy.wordbookTitle} description={copy.wordbookDescription}>
                <Link href={CAMERA_TRANSLATION_PATH} className={button}>
                    <Camera className="size-4" aria-hidden="true" /> {copy.cameraTitle}
                </Link>
            </ServiceHeading>

            {(loading || working) && <p role="status" className="text-sm">{copy.loading}</p>}
            {error && (
                <div className="flex flex-wrap items-center gap-3">
                    <p role="alert" className="text-sm text-red-600 dark:text-red-300">{error}</p>
                    <button type="button" className={button} disabled={working} onClick={() => void load(null)}>
                        {copy.retry}
                    </button>
                </div>
            )}
            {page && (
                <>
                    {page.items.length === 0 && !page.nextCursor && <p>{copy.empty}</p>}
                    {page.items.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                            <input type="search" value={query} onChange={(event) => setQuery(event.target.value)}
                                className="min-h-11 min-w-0 flex-1 rounded-xl border border-slate-300 px-3 dark:border-slate-600"
                                placeholder={t("searchWords")} aria-label={t("searchWords")} />
                            <button type="button" className={button} aria-pressed={hidden}
                                onClick={() => { setHidden(!hidden); setRevealed(new Set()); }}>
                                {t(hidden ? "show" : "hide")}
                            </button>
                        </div>
                    )}
                    {filter && !matches.length && <p role="status">{t("nothing")}</p>}
                    <ul className="grid gap-3 md:grid-cols-2">
                        {matches.map((entry) => (
                            <li key={entry.id}
                                className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
                                <div className="min-w-0 flex-1 space-y-1">
                                    <p className="text-xs font-semibold uppercase text-slate-600 dark:text-slate-300">
                                        {entry.sourceLanguage} → {entry.targetLanguage}
                                    </p>
                                    <p className="break-words font-semibold" lang={entry.sourceLanguage}>{entry.sourceText}</p>
                                    {hidden && !revealed.has(String(entry.id)) ? (
                                        <button type="button" className="min-h-11 text-sm font-semibold text-blue-700 dark:text-blue-200"
                                            onClick={() => setRevealed((ids) => new Set(ids).add(String(entry.id)))}>
                                            {t("show")}
                                        </button>
                                    ) : (
                                        <>
                                            <p className="break-words text-blue-700 dark:text-blue-200" lang={entry.targetLanguage}>
                                                {entry.targetText}
                                            </p>
                                            {entry.context && <p className="break-words text-sm text-slate-600 dark:text-slate-300">{entry.context}</p>}
                                    <NovelOrigin entry={entry} titles={novelTitles} />
                                        </>
                                    )}
                                </div>
                                <button type="button" className={button} disabled={working} onClick={() => void remove(entry)}>
                                    {copy.remove}
                                </button>
                            </li>
                        ))}
                    </ul>
                    {page.nextCursor && (
                        <button type="button" className={button} disabled={working} onClick={() => void load(page.nextCursor)}>
                            {copy.more}
                        </button>
                    )}
                </>
            )}
        </main>
    );
}
