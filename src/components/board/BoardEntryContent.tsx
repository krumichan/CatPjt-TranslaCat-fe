import { useState } from "react";
import { Download } from "lucide-react";
import { useTranslations } from "next-intl";
import ConfirmModal from "@/components/common/ConfirmModal";
import { boardError } from "@/services/board/boardService";
import type { BoardEntry } from "@/types/board";
import { BoardComposer } from "./BoardForms";
import { boardErrorStyle, boardSecondaryButton } from "./boardStyles";
import type { ThreadContext } from "./boardThreadContext";

// 본문·첨부와 작성자 편집 기능을 표시한다.
export function BoardEntryContent({ context, entry, isPost = false, onUpdated, onDeleted }: {
    context: ThreadContext;
    entry: BoardEntry;
    isPost?: boolean;
    onUpdated: () => Promise<void>;
    onDeleted: () => void | Promise<void>;
}) {
    const t = useTranslations("Board");
    const { api, post, board, locale } = context;
    const [original, setOriginal] = useState(false);
    const [editing, setEditing] = useState(false);
    const [confirm, setConfirm] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const reply = isPost ? undefined : entry.id;
    const hasTranslation = Boolean(entry.translatedTitle || entry.translatedContent);

    async function deleteEntry() {
        setBusy(true);
        setError(null);

        // 삭제가 성공하면 현재 화면 또는 부모 댓글 목록을 갱신한다.
        try {
            await api.remove(post, reply);
            setConfirm(false);
            await onDeleted();
        } catch (failure) {
            setConfirm(false);
            setError(boardError(failure));
        } finally {
            setBusy(false);
        }
    }

    async function download(id: string) {
        setError(null);
        try {
            // 다운로드 직전에 새 서명 URL을 발급받고 다른 사이트로 Referrer를 보내지 않는다.
            const { url } = await api.download(post, id);
            const link = document.createElement("a");
            link.href = url;
            link.rel = "noreferrer";
            link.target = "_blank";
            link.click();
        } catch (failure) {
            setError(boardError(failure));
        }
    }

    if (editing) {
        return <BoardComposer board={board} api={api} post={isPost} initial={entry}
            close={() => setEditing(false)} save={async (draft) => {
                await api.update(post, reply, draft);
                setEditing(false);
                await onUpdated();
            }} />;
    }

    return (
        <article className="space-y-3">
            {isPost && <h2 className="break-words text-2xl font-bold">
                {(!original && entry.translatedTitle) || entry.title}
            </h2>}
            <div className="flex flex-wrap items-center gap-3 text-sm text-slate-500 dark:text-slate-400">
                <span>{entry.author ?? t("anonymousAuthor")}</span>
                <time dateTime={entry.createdAt}>{new Date(entry.createdAt).toLocaleString(locale)}</time>
                {entry.secret && <span>{t(isPost ? "secretPost" : "secretReply")}</span>}
            </div>
            <p className="whitespace-pre-wrap break-words leading-relaxed">
                {(!original && entry.translatedContent) || entry.content}
            </p>
            {entry.translating && <p role="status" className="text-xs text-slate-500">{t("translating")}</p>}
            {(hasTranslation || entry.mine) && (
                <div className="flex flex-wrap gap-2">
                    {hasTranslation && (
                        <button type="button" className={boardSecondaryButton} onClick={() => setOriginal((value) => !value)}>
                            {t(original ? "showTranslation" : "showOriginal")}
                        </button>
                    )}
                    {entry.mine && (
                        <>
                            <button type="button" className={boardSecondaryButton} onClick={() => setEditing(true)}>
                                {t("edit")}
                            </button>
                            <button type="button" className={boardSecondaryButton} onClick={() => setConfirm(true)}>
                                {t("delete")}
                            </button>
                        </>
                    )}
                </div>
            )}
            {entry.attachments.length > 0 && (
                <ul aria-label={t("attachments")} className="space-y-2">
                    {entry.attachments.map((file) => (
                        <li key={file.id}>
                            <button type="button" className={boardSecondaryButton} onClick={() => void download(file.id)}>
                                <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                                <span className="break-all">{file.filename}</span>
                            </button>
                        </li>
                    ))}
                </ul>
            )}
            {error && <p role="alert" className={boardErrorStyle}>{t(error)}</p>}
            {confirm && (
                <ConfirmModal
                    isOpen
                    title={t("delete")}
                    description={t("deleteQuestion")}
                    confirmLabel={t("delete")}
                    cancelLabel={t("cancel")}
                    variant="danger"
                    isLoading={busy}
                    onConfirm={deleteEntry}
                    onClose={() => setConfirm(false)}
                />
            )}
        </article>
    );
}
