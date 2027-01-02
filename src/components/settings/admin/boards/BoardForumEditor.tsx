"use client";

import { Surface } from "@/components/common/Surface";
import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";

import { boardError } from "@/services/board/boardService";
import type { BoardForum } from "@/types/board";
import { boardErrorStyle, boardInput, boardPrimaryButton } from "@/components/board/boardStyles";

/** 설정에서 선택된 일반 또는 익명 그룹에 새 카테고리를 추가한다. */
export function BoardForumEditor({ create }: {
    create: (name: string) => Promise<BoardForum>;
}) {
    const t = useTranslations("Board");
    const [open, setOpen] = useState(false);
    const [name, setName] = useState("");
    const [busy, setBusy] = useState(false);
    const [created, setCreated] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    /** 유효한 카테고리 이름을 제출한다. 성공 뒤 서버 표시명을 알리고, 실패 시 입력을 보존한다. */
    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const trimmedName = name.trim();
        if (busy || !trimmedName) {
            return;
        }

        setBusy(true);
        setCreated(null);
        setError(null);
        try {
            const forum = await create(trimmedName);

            // 등록 성공이 확정된 뒤에만 입력을 지워 서버 오류가 난 초안을 보존한다.
            setName("");
            setOpen(false);
            setCreated(forum.name ?? trimmedName);
        } catch (failure) {
            setError(boardError(failure));
        } finally {
            setBusy(false);
        }
    }

    return (
        <>
            <button type="button" className="tc-btn tc-fill" onClick={() => setOpen(true)}>
                {t("createForum")}
            </button>
            {created && <p role="status">{t("categoryAdded", { name: created })}</p>}
            {open && <Surface title={t("createForum")} busy={busy} onDismiss={() => { if (!busy) setOpen(false); }}>
                <form onSubmit={submit} className="space-y-3">
                    <div className="flex flex-wrap items-end gap-2">
                        <label className="min-w-40 grow space-y-1.5 text-sm font-medium">
                            <span className="block">{t("forumName")}</span>
                            <input
                                className={boardInput}
                                value={name}
                                maxLength={60}
                                required
                                disabled={busy}
                                onChange={(event) => setName(event.target.value)}
                            />
                        </label>
                    </div>
                    <div className="tc-dialog-actions">
                        <button type="button" className="tc-btn" disabled={busy} onClick={() => setOpen(false)}>{t("cancel")}</button>
                        <button type="submit" className={boardPrimaryButton} disabled={busy || !name.trim()}>
                            {t(busy ? "saving" : "createForum")}
                        </button>
                    </div>
                    {error && <p role="alert" className={boardErrorStyle}>{t(error)}</p>}
                </form>
            </Surface>}
        </>
    );
}
