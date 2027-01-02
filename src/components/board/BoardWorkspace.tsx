import { useMemo } from "react";
import { ChevronLeft } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { Link, useRouter } from "@/navigation";
import { boardService } from "@/services/board/boardService";
import { type BoardForum, type BoardLocale, type BoardSort } from "@/types/board";
import { BoardThread } from "./BoardThread";
import { boardGroupPath, boardPath } from "./boardNavigation";
import { boardSecondaryButton } from "./boardStyles";
import { BOARD_SURFACE, BoardList } from "./BoardList";

/** 게시판·세션이 같은 API로 목록 또는 글을 표시한다. 글 삭제 후에는 현재 정렬을 보존한 목록 주소로 돌아간다. */
export function BoardWorkspace({ forum, post, language, login, sort, embedded = false }: {
    embedded?: boolean;
    forum: BoardForum;
    post: string | null;
    language: BoardLocale;
    login: string;
    sort: BoardSort;
}) {
    const t = useTranslations("Board");
    const router = useRouter();

    // 게시판이나 로그인 세션이 바뀌면 그 범위의 API를 다시 만들어 이전 조회의 범위를 물려받지 않는다.
    const api = useMemo(() => boardService(forum.id, login), [forum.id, login]);

    // 상세 화면은 현재 정렬의 목록으로, 목록은 접근 가능한 게시판 분류로 돌아가게 한다.
    const title = forum.name ?? (forum.type === "MEMBER" ? t("generalForum") : t(forum.type));
    const back = post
        ? boardPath(forum.id, sort)
        : boardGroupPath(forum.type === "ADMIN" ? "MEMBER" : forum.type);

    return (
        <section aria-label={title} className={cn(BOARD_SURFACE, "min-w-0")}>
            {!embedded && (
                <header className="flex items-center gap-3 border-b border-slate-200 px-4 py-4 sm:px-5 dark:border-white/10">
                    <Link href={back} className={boardSecondaryButton}>
                        <ChevronLeft className="size-4 shrink-0" aria-hidden="true" />
                        <span className="sr-only sm:not-sr-only">{t(post ? "back" : "directoryBack")}</span>
                    </Link>
                    <h1 className="min-w-0 text-xl font-bold wrap-anywhere sm:text-2xl">{title}</h1>
                </header>
            )}
            {post ? (
                <div className="space-y-5 p-4 sm:p-6">
                    <BoardThread
                        board={forum.type}
                        post={post}
                        locale={language}
                        login={login}
                        api={api}
                        onDeleted={() => router.push(boardPath(forum.id, sort))}
                    />
                </div>
            ) : (
                <BoardList forum={forum} locale={language} login={login} api={api} sort={sort} />
            )}
        </section>
    );
}
