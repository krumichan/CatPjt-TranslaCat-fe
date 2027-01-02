"use client";

import {
    AlertCircle,
    Loader2,
    RefreshCw,
    Search,
    X,
} from "lucide-react";
import { ChatHubHeader } from "@/components/chat/hub/ChatHubHeader";
import { useTranslations } from "next-intl";

import { GuideHelpLink } from "@/components/common/GuideHelpLink";
import { OpenChatRoomCard } from "@/components/chat/open-explore/OpenChatRoomCard";
import type { useOpenChatRooms } from "@/hooks/chat/useOpenChatRooms";

type OpenChatExploreController = ReturnType<typeof useOpenChatRooms>;

interface OpenChatExploreViewProps {
    controller: OpenChatExploreController;
}

/** 公開ルームの検索と結果を表示する。最初の読み込みと次ページの追加読み込み・失敗を分け、既存結果を残したまま再試行できるようにする。 */
export function OpenChatExploreView({
    controller,
}: OpenChatExploreViewProps) {
    const t = useTranslations("OpenChatExplore");

    // 検索語、現在表示している結果、追加読み込みの状態を同じコントローラーから受け取る。
    const {
        keyword,
        rooms,
        isLoading,
        isLoadingMore,
        isDebouncing,
        hasNext,
        loadErrorCode,
        loadMoreErrorCode,
        updateKeyword,
        clearKeyword,
        reload,
        loadMore,
    } = controller;

    return (
        <main className="tc-workspace min-h-screen">
            <div className="flex min-w-0 flex-col gap-4">
                <ChatHubHeader active="open" />
                <section className="tc-panel">
                    <div className="mb-3 flex flex-wrap items-center gap-2">
                        <h2 className="font-bold">{t("title")}</h2>
                        <GuideHelpLink topic="chat/open-rooms" variant="text" />
                    </div>
                    <p className="mb-3 text-sm text-[var(--tc-muted)]">{t("description")}</p>
                    <label
                        htmlFor="open-chat-search"
                        className="text-sm font-black text-slate-800 dark:text-slate-100"
                    >
                        {t("search.label")}
                    </label>
                    <div className="relative mt-2">
                        <Search
                            className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400"
                            aria-hidden="true"
                        />
                        <input
                            id="open-chat-search"
                            value={keyword}
                            maxLength={100}
                            autoComplete="off"
                            onChange={(event) =>
                                updateKeyword(event.target.value)
                            }
                            placeholder={t("search.placeholder")}
                            className="min-h-12 w-full rounded-2xl border border-slate-200 bg-slate-50 py-3 pl-12 pr-12 text-sm font-bold text-slate-900 outline-none transition focus:border-orange-400 focus:bg-white focus:ring-4 focus:ring-orange-100 dark:border-white/10 dark:bg-slate-950 dark:text-white dark:focus:ring-orange-500/10"
                        />
                        {keyword && (
                            <button
                                type="button"
                                onClick={clearKeyword}
                                aria-label={t("search.clear")}
                                className="absolute right-2 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-white"
                            >
                                <X className="h-4 w-4" aria-hidden="true" />
                            </button>
                        )}
                    </div>
                    <p className="mt-2 min-h-5 text-xs font-semibold text-slate-400" aria-live="polite">
                        {isDebouncing ? t("search.searching") : t("search.help")}
                    </p>
                </section>

                {isLoading ? (
                    <section className="flex min-h-72 items-center justify-center rounded-[2rem] border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                        <Loader2 className="mr-2 h-5 w-5 animate-spin text-orange-500" aria-hidden="true" />
                        <span className="text-sm font-bold text-slate-500 dark:text-slate-300">
                            {t("loading")}
                        </span>
                    </section>
                ) : loadErrorCode ? (
                    <section className="flex min-h-72 flex-col items-center justify-center rounded-[2rem] border border-rose-200 bg-rose-50 p-6 text-center dark:border-rose-400/30 dark:bg-rose-500/10">
                        <AlertCircle className="h-10 w-10 text-rose-500" aria-hidden="true" />
                        <h2 className="mt-4 text-lg font-black text-rose-700 dark:text-rose-100">
                            {t("error.title")}
                        </h2>
                        <p className="mt-2 text-sm text-rose-600 dark:text-rose-200">
                            {t("error.description")}
                        </p>
                        <button
                            type="button"
                            onClick={() => void reload()}
                            className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-2xl bg-rose-500 px-4 py-3 text-sm font-black text-white transition hover:bg-rose-600"
                        >
                            <RefreshCw className="h-4 w-4" aria-hidden="true" />
                            {t("error.retry")}
                        </button>
                    </section>
                ) : rooms.length === 0 ? (
                    <section className="flex min-h-72 flex-col items-center justify-center rounded-[2rem] border border-dashed border-slate-300 bg-white p-6 text-center dark:border-white/15 dark:bg-slate-900">
                        <Search className="h-10 w-10 text-slate-300" aria-hidden="true" />
                        <h2 className="mt-4 text-lg font-black text-slate-800 dark:text-slate-100">
                            {keyword.trim() ? t("empty.searchTitle") : t("empty.title")}
                        </h2>
                        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                            {keyword.trim() ? t("empty.searchDescription") : t("empty.description")}
                        </p>
                    </section>
                ) : (
                    <>
                        <section
                            aria-label={t("listLabel")}
                            className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
                        >
                            {rooms.map((room) => (
                                <OpenChatRoomCard key={room.id} room={room} />
                            ))}
                        </section>

                        {hasNext && (
                            <div className="flex flex-col items-center gap-3">
                                {loadMoreErrorCode && (
                                    <p role="alert" className="text-sm font-bold text-rose-500">
                                        {t("loadMoreFailed")}
                                    </p>
                                )}
                                <button
                                    type="button"
                                    data-testid="open-chat-load-more"
                                    disabled={isLoadingMore}
                                    onClick={() => void loadMore()}
                                    className="inline-flex min-h-11 items-center gap-2 rounded-2xl border border-slate-200 bg-white px-5 py-3 text-sm font-black text-slate-700 transition hover:border-orange-300 hover:text-orange-500 disabled:opacity-50 dark:border-white/10 dark:bg-slate-900 dark:text-slate-200"
                                >
                                    {isLoadingMore && (
                                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                                    )}
                                    {isLoadingMore ? t("loadingMore") : t("loadMore")}
                                </button>
                            </div>
                        )}
                    </>
                )}
            </div>
        </main>
    );
}
