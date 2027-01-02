import { SyntheticEvent, useId } from "react";
import { UserPlus } from "lucide-react";
import { useTranslations } from "next-intl";

type AccountBookMemberInviteFormProps = {
    publicId: string;
    isInviting: boolean;
    isBusy: boolean;
    canInvite: boolean;
    onPublicIdChange: (publicId: string) => void;
    onCancel?: () => void;
    onInvite: (event: SyntheticEvent) => void;
};

/** 既存の招待処理に入力値を渡す。単独表示では送信せずに閉じる操作も提供する。 */
export default function AccountBookMemberInviteForm({
    publicId,
    isInviting,
    isBusy,
    canInvite,
    onPublicIdChange,
    onInvite,
    onCancel,
}: AccountBookMemberInviteFormProps) {
    const t = useTranslations("AccountBook.memberModal");

    const id = useId();

    return (
        <form onSubmit={onInvite} className="b-member-form">
            <label htmlFor={id}>{t("fields.publicId")}</label>
            <input
                id={id}
                aria-describedby={`${id}-hint`}
                value={publicId}
                onChange={(event) => onPublicIdChange(event.target.value)}
                disabled={isBusy}
                placeholder={t("placeholders.publicId")}
            />
            <p id={`${id}-hint`}>{t("helps.publicId")}</p>

            <div className="tc-dialog-actions">
                {onCancel && (
                    <button type="button" className="tc-btn" disabled={isBusy} onClick={onCancel}>
                        {t("removeConfirm.cancel")}
                    </button>
                )}
                <button type="submit" disabled={!canInvite || isBusy} className="tc-btn tc-fill">
                    <UserPlus size={16} aria-hidden />
                    {isInviting ? t("actions.inviting") : t("actions.invite")}
                </button>
            </div>
        </form>
    );
}
