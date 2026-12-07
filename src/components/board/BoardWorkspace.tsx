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

// 같은 게시판의 목록과 글 상세가 세션으로 범위가 지정된 API를 공유한다.
export function BoardWorkspace({ forum, post, language, login, sort }: {
    forum: BoardForum;
    post: string | null;
    language: BoardLocale;
    login: string;
    sort: BoardSort;
}) {
    const t = useTranslations("Board");
    const router = useRouter();
    const api = useMemo(() => boardService(forum.id, login), [forum.id, login]);

    const title = forum.name ?? (forum.type === "MEMBER" ? t("generalForum") : t(forum.type));
    const back = post
        ? boardPath(forum.id, sort)
        : boardGroupPath(forum.type === "ADMIN" ? "MEMBER" : forum.type);

    return (
        <section aria-label={title} className={cn(BOARD_SURFACE, "min-w-0")}>
            <header className="flex items-center gap-3 border-b border-slate-200 px-4 py-4 sm:px-5 dark:border-white/10">
                <Link href={back} className={boardSecondaryButton}>
                    <ChevronLeft className="size-4 shrink-0" aria-hidden="true" />
                    <span className="sr-only sm:not-sr-only">{t(post ? "back" : "directoryBack")}</span>
                </Link>
                <h1 className="min-w-0 text-xl font-bold wrap-anywhere sm:text-2xl">{title}</h1>
            </header>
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
