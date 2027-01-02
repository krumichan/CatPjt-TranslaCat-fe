import { useTranslations } from "next-intl";

import { AccountBookInvitation } from "@/types/accountBook";
import AccountBookPendingInvitationItem from "@/components/account-book/member/modal/AccountBookPendingInvitationItem";

type AccountBookPendingInvitationSectionProps = {
    invitations: AccountBookInvitation[];
    isLoading: boolean;
    isError: unknown;
    isBusy: boolean;
    cancelingInvitationId: number | null;
    onClickCancel: (invitationId: number) => void;
};

/** 未回答の招待とその取得状態を表示する。 */
export default function AccountBookPendingInvitationSection({
    invitations,
    isLoading,
    isError,
    isBusy,
    cancelingInvitationId,
    onClickCancel,
}: AccountBookPendingInvitationSectionProps) {
    const t = useTranslations("AccountBook.memberModal");

    return (
        <section>
            <div className="b-member-caption">
                <h3>
                    {t("pendingInvitations.title")}
                </h3>

                <span>
                    {t("pendingInvitations.count", {
                        count: invitations.length,
                    })}
                </span>
            </div>

            {isLoading ? (
                <p className="b-member-notice">
                    {t("messages.loading")}
                </p>
            ) : isError ? (
                <p className="rounded-xl bg-red-50 px-3 py-3 text-sm text-red-500 dark:bg-red-500/10 dark:text-red-300">
                    {t("pendingInvitations.loadFailed")}
                </p>
            ) : invitations.length === 0 ? (
                <p className="b-member-notice">
                    {t("pendingInvitations.empty")}
                </p>
            ) : (
                <div>
                    {invitations.map((invitation) => (
                        <AccountBookPendingInvitationItem
                            key={invitation.id}
                            invitation={invitation}
                            isBusy={isBusy}
                            isCanceling={cancelingInvitationId === invitation.id}
                            onClickCancel={onClickCancel}
                        />
                    ))}
                </div>
            )}
        </section>
    );
}
