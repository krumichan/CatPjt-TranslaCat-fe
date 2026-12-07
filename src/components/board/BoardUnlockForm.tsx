import { useState, type FormEvent } from "react";
import { LockKeyhole } from "lucide-react";
import { useTranslations } from "next-intl";
import { boardError } from "@/services/board/boardService";
import { boardErrorStyle, boardInput, boardPrimaryButton } from "./boardStyles";

/** 비밀번호로 잠긴 게시글이나 댓글의 해제를 요청한다. */
export function BoardUnlockForm({ post, unlock }: {
    post: boolean;
    unlock: (password: string) => Promise<void>;
}) {
    const t = useTranslations("Board");
    const [password, setPassword] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setBusy(true);
        setError(null);

        // 성공하면 서버의 잠금 상태를 다시 읽고 입력 필드에서 비밀번호를 지운다.
        try {
            await unlock(password);
            setPassword("");
        } catch (failure) {
            setError(boardError(failure));
        } finally {
            setBusy(false);
        }
    }

    return (
        <form onSubmit={submit} className="space-y-3 rounded-xl bg-slate-50 p-4 dark:bg-white/5">
            <p className="flex items-center gap-2 text-sm font-semibold">
                <LockKeyhole className="h-4 w-4" aria-hidden="true" />
                {t(post ? "secretPost" : "secretReply")}
            </p>
            <label className="grid gap-2 text-sm">
                {t("password")}
                <input className={boardInput} type="password" autoComplete="off" required maxLength={72}
                    value={password} disabled={busy} onChange={(event) => setPassword(event.target.value)} />
            </label>
            {error && <p role="alert" className={boardErrorStyle}>{t(error)}</p>}
            <button className={boardPrimaryButton} disabled={busy}>{t("unlock")}</button>
        </form>
    );
}
