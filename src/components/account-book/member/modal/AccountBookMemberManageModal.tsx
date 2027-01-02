import { createPortal } from "react-dom";
import { useState } from "react";
import { Surface } from "@/components/common/Surface";
import { UserPlus, X } from "lucide-react";
import { useTranslations } from "next-intl";

import ConfirmModal from "@/components/common/ConfirmModal";
import AccountBookMemberInviteForm from "@/components/account-book/member/modal/AccountBookMemberInviteForm";
import AccountBookMemberListSection from "@/components/account-book/member/modal/AccountBookMemberListSection";
import AccountBookPendingInvitationSection from "@/components/account-book/member/modal/AccountBookPendingInvitationSection";
import { useAccountBookMemberManageModal } from "@/components/account-book/member/modal/useAccountBookMemberManageModal";
import { GuideHelpLink } from "@/components/common/GuideHelpLink";

type AccountBookMemberManageModalProps = {
    accountBookId: number;
    accountBookName?: string;
    inline?: boolean;
    onClose: () => void;
};

/** 一覧タブと管理ダイアログで同じ取得結果を使い、削除には別の確認を求める。 */
export default function AccountBookMemberManageModal({
    accountBookId,
    accountBookName,
    inline = false,
    onClose,
}: AccountBookMemberManageModalProps) {
    const t = useTranslations("AccountBook.memberModal");
    const [inviteOpen, setInviteOpen] = useState(false);
    const modal = useAccountBookMemberManageModal({
        accountBookId,
        onClose: inline ? () => setInviteOpen(false) : onClose,
        onInvited: () => setInviteOpen(false),
    });

    if (typeof document === "undefined") return null;

    // 入口を切り替えても、入力値と送信中の制御を同じフックに委ねる。
    const form = (
        <AccountBookMemberInviteForm
            publicId={modal.publicId}
            isInviting={modal.isInviting}
            isBusy={modal.isBusy}
            canInvite={modal.canInvite}
            onPublicIdChange={modal.setPublicId}
            onInvite={modal.handleInvite}
            onCancel={inline ? modal.handleClose : undefined}
        />
    );
    const lists = (
        <div className="b-member-lists">
            <AccountBookMemberListSection
                members={modal.members}
                isLoading={modal.isMemberLoading}
                isError={modal.isMemberError}
                isBusy={modal.isBusy}
                onClickRemove={modal.setRemovingMember}
            />

            <AccountBookPendingInvitationSection
                invitations={modal.pendingInvitations}
                isLoading={modal.isInvitationLoading}
                isError={modal.isInvitationError}
                isBusy={modal.isBusy}
                cancelingInvitationId={modal.cancelingInvitationId}
                onClickCancel={modal.handleCancelInvitation}
            />
        </div>
    );
    const title = (
        <div className="flex min-w-0 items-center gap-1">
            <h2>{t("title")}</h2>
            <GuideHelpLink topic="account-books/sharing" />
        </div>
    );
    const confirmation = (
        <ConfirmModal
            layer="nested"
            isOpen={!!modal.removingMember}
            title={t("removeConfirm.title")}
            description={
                modal.removingMember
                    ? t("removeConfirm.description", {
                        name:
                            modal.removingMember.username ||
                            modal.removingMember.publicId,
                    })
                    : undefined
            }
            confirmLabel={t("actions.remove")}
            variant="danger"
            isLoading={modal.isRemoving}
            closeOnBackdrop={!modal.isRemoving}
            onClose={modal.handleCloseRemoveConfirm}
            onConfirm={modal.handleRemoveMember}
        />
    );

    // タブでは招待フォームだけを最前面に表示する。
    if (inline) {
        return (
            <section className="b-member-panel" aria-label={t("title")}>
                <div className="b-member-heading">
                    {title}
                    <button
                        type="button"
                        className="tc-btn"
                        aria-haspopup="dialog"
                        disabled={modal.isBusy}
                        onClick={() => setInviteOpen(true)}
                    >
                        <UserPlus size={16} aria-hidden />
                        {t("inviteTitle")}
                    </button>
                </div>
                {lists}
                {inviteOpen && (
                    <Surface title={t("inviteTitle")} busy={modal.isBusy} onDismiss={modal.handleClose}>
                        {form}
                    </Surface>
                )}
                {confirmation}
            </section>
        );
    }

    // ヘッダーから開いた場合は、元のタブと選択月を変更しない。
    return createPortal(
        <>
            <div className="tc-shade fixed inset-0 z-100" />
            <div className="tc-modal-root b-book-modal fixed inset-0 z-101 flex items-center justify-center">
                <div role="dialog" aria-modal="true" aria-label={t("title")} className="tc-dialog b-book-panel flex flex-col overflow-hidden">
                    <header className="b-member-heading">
                        {title}
                        <button
                            type="button"
                            onClick={modal.handleClose}
                            disabled={modal.isBusy}
                            className="tc-mini"
                            aria-label={t("actions.close")}
                        >
                            <X size={18} aria-hidden />
                        </button>
                    </header>
                    <div className="tc-dialog-body min-h-0 overflow-y-auto">
                        <p className="b-member-description">
                            {accountBookName
                                ? t("descriptionWithName", { name: accountBookName })
                                : t("description")}
                        </p>
                        {form}
                        {lists}
                    </div>
                </div>
            </div>
            {confirmation}
        </>,
        document.body,
    );
}
