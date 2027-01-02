"use client";

import { ServiceHeading } from "@/components/service-select/ServiceHeading";
import { useMemo } from "react";
import { Settings } from "lucide-react";
import { useSession } from "next-auth/react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import useSWR, { SWRConfig } from "swr";
import { ROUTES } from "@/constants/routes";
import { cn } from "@/lib/utils";
import { Link } from "@/navigation";
import { boardDirectory, boardError } from "@/services/board/boardService";
import { BOARD_TOPIC_TYPES, BOARD_TYPES, type BoardLocale, type BoardSort } from "@/types/board";
import { BoardDirectory } from "./BoardDirectory";
import { boardErrorStyle, boardSecondaryButton } from "./boardStyles";
import { BoardWorkspace } from "./BoardWorkspace";

const POST_ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** 로그인한 사용자에게 게시판 목록을 보여주고 주소에서 선택된 게시판을 연다. */
export function BoardSmartPage() {
    // 세션별로 게시판 목록을 읽어 관리자용 게시판이 계정 전환 후 남지 않게 한다.
    const { data: session, status } = useSession();
    const t = useTranslations("Board");
    const settings = useTranslations("Settings.boards");
    const locale = useLocale();
    const params = useSearchParams();
    const login = session?.loginSessionId;
    const authenticated = status === "authenticated" && Boolean(login);
    const isAdmin = session?.user?.role === "ADMIN";
    const directory = useMemo(() => boardDirectory(login ?? ""), [login]);
    const { data: forums, error } = useSWR(
        authenticated ? ["board-directory", login] : null,
        directory.list,
        { shouldRetryOnError: false },
    );

    // 그룹 선택과 글 주소를 구분한다. 이전 주소는 서버에서 글의 실제 게시판을 찾는다.
    const rawPost = params.get("post");
    const post = rawPost && POST_ID.test(rawPost) ? rawPost : null;
    const forumId = params.get("forum");
    const legacyBoard = params.get("board");
    const legacyType = BOARD_TYPES.find((type) => type === (legacyBoard ?? "MEMBER"));
    const legacyCategory = params.get("category");
    const legacyPost = authenticated && forumId === null && post && legacyType && (legacyType !== "ADMIN" || isAdmin)
        ? { type: legacyType, post }
        : null;
    const { data: location, error: locationError } = useSWR(
        legacyPost ? ["board-location", login, legacyPost.type, legacyPost.post] as const : null,
        ([, , type, id]) => directory.locate(type, id),
        { shouldRetryOnError: false },
    );

    const showingForum = forumId !== null || legacyBoard !== null || legacyCategory !== null || post !== null;
    const legacyForum = forums?.find(({ id, type }) => id === legacyCategory && type === legacyType);
    const selectedId = forumId ?? location?.id ?? legacyForum?.id ?? legacyType;
    const group = BOARD_TOPIC_TYPES.find((type) => type === params.get("group")) ?? "MEMBER";
    // 직접 주소의 접근 판정은 그대로 두고 분류에서는 서버가 반환한 기본 게시판만 미리 연다.
    const forum = showingForum
        ? forums?.find(({ id }) => id === selectedId)
        : forums?.find(({ id, type }) => id === group && type === group);
    const sort: BoardSort = params.get("sort") === "POPULAR" ? "POPULAR" : "LATEST";

    // 학습 모드의 게시글은 기존과 동일하게 한국어로 번역해 표시한다.
    const language: BoardLocale = locale === "ja" || locale === "en" ? locale : "ko";
    const failure = error || locationError;
    const waiting = status === "loading" || authenticated && (!forums || (legacyPost !== null && !location));

    return (
        <div className="tc-workspace space-y-4">
            {!showingForum && (
                <ServiceHeading art="tm-post" title={t("title")}>
                    {authenticated && isAdmin && (
                        <Link
                            href={ROUTES.BOARD_SETTINGS}
                            className={cn(boardSecondaryButton, "size-11 shrink-0 p-0")}
                            aria-label={settings("title")}
                            title={settings("title")}
                        >
                            <Settings className="size-5" aria-hidden="true" />
                        </Link>
                    )}
                </ServiceHeading>
            )}
            {failure ? (
                <p role="alert" className={boardErrorStyle}>{t(boardError(failure))}</p>
            ) : waiting ? (
                <p role="status">{t("loading")}</p>
            ) : !authenticated || !login || !forums ? (
                <p className="rounded-xl border border-slate-200 p-6 dark:border-white/10">{t("loginRequired")}</p>
            ) : showingForum && !forum ? (
                <p role="alert" className={boardErrorStyle}>{t("accessError")}</p>
            ) : (
                <>
                    <div className={showingForum ? "contents" : "b-forums"}>
                    {!showingForum && <BoardDirectory forums={forums} group={group} />}
                    {forum && (
                        // 게시판을 전환하면 현재 글·댓글·잠금 해제 캐시를 분리한다.
                        <SWRConfig
                            key={`${login}:${forum.id}:${post ?? ""}:${language}:${sort}`}
                            value={{ provider: () => new Map() }}
                        >
                            <BoardWorkspace embedded={!showingForum} forum={forum} post={post} language={language} login={login} sort={sort} />
                        </SWRConfig>
                    )}
                    </div>
                </>
            )}
        </div>
    );
}
