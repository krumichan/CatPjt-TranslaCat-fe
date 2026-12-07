"use client";

import { useEffect } from "react";
import { useTranslations } from "next-intl";
import useSWR from "swr";
import { boardError } from "@/services/board/boardService";
import { BoardUnlockForm } from "./BoardForms";
import { BoardPostActions } from "./BoardPostActions";
import { boardErrorStyle } from "./boardStyles";
import type { ThreadContext } from "./boardThreadContext";
import { BoardReplyList } from "./BoardReplyList";
import { BoardEntryContent } from "./BoardEntryContent";

/** 게시글 본문과 댓글을 열고 화면에 표시된 본문만 조회로 집계한다. */
export function BoardThread({ onDeleted, ...context }: ThreadContext & {
    onDeleted: () => void;
}) {
    const t = useTranslations("Board");
    const { api, board, post, locale, login } = context;
    const { data, error, mutate } = useSWR(
        ["board-post", login, board, post, locale],
        () => api.post(post, locale),
        {
            refreshInterval: (entry) => entry?.translating || (entry?.secret && !entry.locked) ? 3000 : 0,
            shouldRetryOnError: false,
            revalidateIfStale: true,
        },
    );
    const visible = Boolean(data && !data.locked && !data.mine && data.viewCount != null && !error);

    // 목록 프리페치, 잠긴 글, 배경 탭의 갱신은 실제 읽기로 집계하지 않는다.
    useEffect(() => {
        if (!visible) {
            return;
        }

        let active = true;
        let sent = false;
        // 사용자가 글 탭을 보게 될 때 세션이 허용하는 경우에만 한 번 전송한다.
        function recordVisiblePost() {
            if (sent || document.visibilityState !== "visible") {
                return;
            }
            sent = true;
            void api.recordView(post).then((viewCount) => {
                if (active) {
                    void mutate((entry) => entry && !entry.locked ? { ...entry, viewCount } : entry, false);
                }
            }).catch(() => {
                // 조회수 요청이 일시적으로 실패해도 본문과 댓글은 읽을 수 있다.
                sent = false;
            });
        }

        recordVisiblePost();
        document.addEventListener("visibilitychange", recordVisiblePost);
        return () => {
            active = false;
            document.removeEventListener("visibilitychange", recordVisiblePost);
        };
    }, [api, mutate, post, visible]);

    if (error) return <p role="alert" className={boardErrorStyle}>{t(boardError(error))}</p>;
    if (!data) return <p role="status">{t("loading")}</p>;
    if (data.locked) {
        return <BoardUnlockForm post unlock={async (password) => {
            await api.unlock(post, undefined, password);
            await mutate();
        }} />;
    }

    return (
        <>
            <BoardEntryContent entry={data} context={context} isPost
                onUpdated={async () => { await mutate(); }} onDeleted={onDeleted} />
            <BoardPostActions
                entry={data}
                api={api}
                onVoted={async (reactions) => {
                    await mutate((entry) => entry && !entry.locked ? { ...entry, reactions } : entry, false);
                }}
            />
            <section aria-label={t("comments")} className="space-y-4 border-t border-slate-200 pt-5 dark:border-white/10">
                <h2 className="text-lg font-semibold">{t("comments")}</h2>
                <BoardReplyList context={context} protectedThread={data.secret} />
            </section>
        </>
    );
}
