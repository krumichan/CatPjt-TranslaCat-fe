import { useState } from "react";
import { useTranslations } from "next-intl";
import useSWR from "swr";
import { boardError } from "@/services/board/boardService";
import type { BoardDraft } from "@/types/board";
import { BoardComposer, BoardUnlockForm } from "./BoardForms";
import { boardErrorStyle, boardPrimaryButton, boardSecondaryButton } from "./boardStyles";
import type { ThreadContext } from "./boardThreadContext";
import { BoardReply } from "./BoardReply";

/** 현재 게시글의 댓글 페이지와 해당 깊이의 작성·잠금 해제를 처리한다. */
export function BoardReplyList({ context, parent, protectedThread = false, depth = 1 }: {
    context: ThreadContext;
    parent?: string;
    protectedThread?: boolean;
    depth?: number;
}) {
    const t = useTranslations("Board");
    const { api, board, post, locale, login } = context;
    const [page, setPage] = useState(0);
    const [composing, setComposing] = useState(false);
    const { data, error, mutate } = useSWR(
        ["board-replies", login, board, post, parent ?? "", locale, page],
        () => api.replies(post, parent, locale, page),
        {
            refreshInterval: (current) => protectedThread || current?.items.some((entry) =>
                entry.translating || entry.secret && !entry.locked) ? 3000 : 0,
            shouldRetryOnError: false,
        },
    );

    async function saveReply(draft: BoardDraft) {
        // 새 답글을 저장한 뒤 현재 스레드 목록의 잠금·번역 상태를 다시 읽는다.
        await api.reply(post, parent, draft);
        setComposing(false);
        await mutate();
    }

    if (error) return <p role="alert" className={boardErrorStyle}>{t(boardError(error))}</p>;
    if (!data) return <p role="status">{t("loading")}</p>;

    return (
        <div className="space-y-3">
            {data.items.map((entry) => (
                <div key={entry.id} className="space-y-3 rounded-xl border border-slate-100 p-3 sm:p-4 dark:border-white/10">
                    {entry.locked ? (
                        <BoardUnlockForm post={false} unlock={async (password) => {
                            await api.unlock(post, entry.id, password);
                            await mutate();
                        }} />
                    ) : (
                        <BoardReply entry={entry} context={context} depth={depth}
                            onChanged={async () => { await mutate(); }}>
                            <BoardReplyList
                                context={context}
                                parent={entry.id}
                                protectedThread={entry.secret}
                                depth={depth + 1}
                            />
                        </BoardReply>
                    )}
                </div>
            ))}
            {!data.items.length && !parent && <p className="text-sm text-slate-500">{t("noComments")}</p>}
            {(page > 0 || data.hasMore) && (
                <div className="flex gap-2">
                    <button type="button" className={boardSecondaryButton} disabled={!page}
                        onClick={() => setPage((value) => value - 1)}>{t("previous")}</button>
                    <button type="button" className={boardSecondaryButton} disabled={!data.hasMore}
                        onClick={() => setPage((value) => value + 1)}>{t("next")}</button>
                </div>
            )}
            {composing ? (
                <BoardComposer board={board} api={api} post={false} save={saveReply} close={() => setComposing(false)} />
            ) : (
                <button type="button" className={boardPrimaryButton}
                    onClick={() => setComposing(true)}>{t(parent ? "newReply" : "newComment")}</button>
            )}
        </div>
    );
}
