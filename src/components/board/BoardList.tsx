import { Surface } from "@/components/common/Surface";
import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, ClipboardList, Languages, LockKeyhole, PencilLine } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import useSWR from "swr";
import { cn } from "@/lib/utils";
import { Link, useRouter } from "@/navigation";
import { boardError, type BoardApi } from "@/services/board/boardService";
import { type BoardForum, type BoardLocale, type BoardSort } from "@/types/board";
import { BoardComposer } from "./BoardForms";
import { boardPath } from "./boardNavigation";
import { boardErrorStyle, boardPrimaryButton, boardSecondaryButton } from "./boardStyles";

const BOARD_ROW_LAYOUT = cn(
    "grid items-center gap-x-4 px-4 sm:px-5",
    "sm:grid-cols-[minmax(0,1fr)_minmax(5rem,0.25fr)_6.75rem_3.75rem_1rem]",
);

export const BOARD_SURFACE = "rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-white/10 dark:bg-slate-900";

// 현재 게시판의 글 목록을 표시하고 목록에서 새 글을 작성한다.
export function BoardList({ forum, locale, login, api, sort }: {
    forum: BoardForum;
    locale: BoardLocale;
    login: string;
    api: BoardApi;
    sort: BoardSort;
}) {
    // 페이지 이동과 원문 표시 여부는 현재 목록 화면에만 적용한다.
    const t = useTranslations("Board");
    const format = useFormatter();
    const router = useRouter();
    const [page, setPage] = useState(0);
    const [composing, setComposing] = useState(false);
    const [query, setQuery] = useState("");
    const [originals, setOriginals] = useState(false);

    // 요청 범위별로 목록을 나누고 번역 대기 중인 항목이 있을 때 목록을 갱신한다.
    const { data, isLoading, error, mutate } = useSWR(
        ["board-list", login, forum.id, locale, page, sort],
        () => api.list(locale, page, sort),
        {
            refreshInterval: (current) => current?.items.some((entry) => entry.translating) ? 2500 : 0,
            shouldRetryOnError: false,
        },
    );
    const dateFormat = useMemo(() => new Intl.DateTimeFormat(locale), [locale]);

    // 현재 페이지에 표시할 수 있는 제목과 작성자만 검색하며 잠긴 글의 원문은 제외한다.
    const filter = query.trim().toLocaleLowerCase();
    const matches = data?.items.filter((entry) => {
        const title = entry.locked ? t("secretPost") : (!originals && entry.translatedTitle) || entry.title;
        return [title, entry.author ?? t("anonymousAuthor")].join(" ").toLocaleLowerCase().includes(filter);
    }) ?? [];

    return (
        <>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 sm:px-5 dark:border-white/10">
                <nav aria-label={t("sort")} className="tc-tabs b-sort">
                    {(["LATEST", "POPULAR"] as const).map((order) => (
                        <Link
                            key={order}
                            href={boardPath(forum.id, order)}
                            aria-current={order === sort ? "page" : undefined}
                            className={cn(
                                "rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 dark:text-slate-300",
                                "aria-[current=page]:bg-white aria-[current=page]:text-violet-700",
                                "dark:aria-[current=page]:bg-white/10 dark:aria-[current=page]:text-violet-300",
                            )}
                        >
                            {t(order === "POPULAR" ? "popular" : "latest")}
                        </Link>
                    ))}
                </nav>
                <div className="ml-auto flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        className={boardSecondaryButton}
                        onClick={() => setOriginals((value) => !value)}
                    >
                        <Languages className="size-4" aria-hidden="true" />
                        {t(originals ? "showTranslation" : "showOriginal")}
                    </button>
                    <button type="button" className={cn(boardPrimaryButton, "b-compose")} onClick={() => setComposing(true)}>
                        <PencilLine size={19} aria-hidden="true" />
                        {t("newPost")}
                    </button>
                </div>
            </div>
            {composing && (
                <Surface title={t("newPost")} onDismiss={() => setComposing(false)}>
                    <BoardComposer
                        board={forum.type}
                        api={api}
                        post
                        close={() => setComposing(false)}
                        save={async (draft) => {
                            // 저장에 성공하면 목록을 갱신하고 새 게시글로 이동한다.
                            const created = await api.createPost(draft);
                            void mutate();
                            router.push(boardPath(forum.id, "LATEST", created.id));
                        }}
                    />
                </Surface>
            )}
            <label className="b-post-search">
                <input type="search" value={query} onChange={(event) => setQuery(event.target.value)}
                    placeholder={t("postTitle") + " · " + t("author")} aria-label={t("postTitle") + " · " + t("author")} />
            </label>
            {error ? (
                <p role="alert" className={cn(boardErrorStyle, "m-4 sm:mx-5")}>{t(boardError(error))}</p>
            ) : isLoading ? (
                <p role="status" className="border-t border-slate-200 px-4 py-10 text-center text-sm dark:border-white/10">
                    {t("loading")}
                </p>
            ) : matches.length ? (
                <>
                    <div
                        aria-hidden="true"
                        className={cn(
                            BOARD_ROW_LAYOUT,
                            "hidden border-b border-slate-200 bg-slate-50 py-2.5 text-xs font-semibold text-slate-600",
                            "sm:grid dark:border-white/10 dark:bg-white/5 dark:text-slate-300",
                        )}
                    >
                        <span>{t("postTitle")}</span>
                        <span>{t("author")}</span>
                        <span className="text-right">{t("createdAt")}</span>
                        <span className="text-right">{t("views")}</span>
                    </div>
                    {/* 모바일에서는 제목 아래에 작성자와 날짜를 배치하고 제목 전체를 읽을 수 있게 줄바꿈한다. */}
                    <ul className="divide-y divide-slate-100 dark:divide-white/10">
                        {matches.map((entry) => (
                            <li key={entry.id}>
                                <Link
                                    href={boardPath(forum.id, sort, entry.id)}
                                    className={cn(
                                        BOARD_ROW_LAYOUT,
                                        "group min-h-15 grid-cols-[minmax(0,1fr)_auto_auto_1rem] gap-y-1 py-3",
                                        "hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2",
                                        "focus-visible:outline-violet-500 dark:hover:bg-white/5",
                                    )}
                                >
                                    <span className="col-span-3 flex min-w-0 flex-wrap items-start gap-2 sm:col-span-1">
                                        {entry.locked && (
                                            <LockKeyhole className="mt-0.5 size-4 shrink-0 text-violet-600 dark:text-violet-300" aria-hidden="true" />
                                        )}
                                        <span className="min-w-0 text-sm font-semibold wrap-anywhere group-hover:text-violet-700 dark:group-hover:text-violet-300">
                                            {entry.locked ? t("secretPost") : (!originals && entry.translatedTitle) || entry.title}
                                        </span>
                                    </span>
                                    {entry.locked ? (
                                        <span className="text-sm text-slate-500" aria-hidden="true">
                                            <span className="hidden sm:inline">—</span>
                                        </span>
                                    ) : (
                                        <span className="truncate text-xs text-slate-500 sm:text-sm">
                                            {entry.author ?? t("anonymousAuthor")}
                                        </span>
                                    )}
                                    <time dateTime={entry.createdAt} className="text-right text-xs whitespace-nowrap text-slate-500 sm:text-sm">
                                        {dateFormat.format(new Date(entry.createdAt))}
                                    </time>
                                    <span className="text-right text-xs whitespace-nowrap text-slate-500 sm:text-sm">
                                        {!entry.locked && entry.viewCount != null && (
                                            <>
                                                <span className="sm:hidden">{t("viewCount", { count: entry.viewCount })}</span>
                                                <span className="hidden sm:inline">{format.number(entry.viewCount)}</span>
                                            </>
                                        )}
                                    </span>
                                    <ChevronRight
                                        className="col-start-4 row-span-2 row-start-1 size-4 text-slate-400 sm:col-start-5 sm:row-span-1"
                                        aria-hidden="true"
                                    />
                                </Link>
                            </li>
                        ))}
                    </ul>
                </>
            ) : (
                <div className="flex flex-col items-center gap-3 border-t border-slate-200 px-4 py-12 text-center dark:border-white/10">
                    <ClipboardList className="size-7 text-slate-400" aria-hidden="true" />
                    <p className="text-sm text-slate-500">{t(sort === "POPULAR" ? "emptyPopular" : "empty")}</p>
                </div>
            )}
            {(page > 0 || data?.hasMore) && (
                <div className="flex flex-wrap items-center justify-center gap-3 border-t border-slate-200 px-4 py-3 dark:border-white/10">
                    <button
                        type="button"
                        disabled={page === 0}
                        className={boardSecondaryButton}
                        onClick={() => setPage((value) => value - 1)}
                    >
                        <ChevronLeft className="size-4" aria-hidden="true" />
                        {t("previous")}
                    </button>
                    <span className="text-sm text-slate-500" aria-live="polite">{t("page", { number: page + 1 })}</span>
                    <button
                        type="button"
                        disabled={!data?.hasMore}
                        className={boardSecondaryButton}
                        onClick={() => setPage((value) => value + 1)}
                    >
                        {t("next")}
                        <ChevronRight className="size-4" aria-hidden="true" />
                    </button>
                </div>
            )}
        </>
    );
}
