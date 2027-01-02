import { XCircle } from "lucide-react";
import { useTranslations } from "next-intl";

import { AccountBookInvitation } from "@/types/accountBook";

type AccountBookPendingInvitationItemProps = {
    invitation: AccountBookInvitation;
    isBusy: boolean;
    isCanceling: boolean;
    onClickCancel: (invitationId: number) => void;
};

/** 処理中は招待を重ねて取り消せないようにする。 */
export default function AccountBookPendingInvitationItem({
    invitation,
    isBusy,
    isCanceling,
    onClickCancel,
}: AccountBookPendingInvitationItemProps) {
    const t = useTranslations("AccountBook.memberModal");

    return (
        <div className="b-member-row b-member-pending">
            <div className="min-w-0">
                <p className="b-member-name">
                    {invitation.inviteeUsername ||
                        invitation.inviteePublicId}
                </p>

                <p className="b-member-id">
                    {invitation.inviteePublicId}
                </p>
            </div>

            <div className="flex shrink-0 items-center gap-2">
                <span className="b-member-badge">
                    {t(`invitationStatus.${invitation.status}`)}
                </span>

                <button
                    type="button"
                    onClick={() => onClickCancel(invitation.id)}
                    disabled={isBusy}
                    className="tc-mini b-member-danger"
                    aria-label={t("actions.cancelInvitationAria", {
                        name:
                            invitation.inviteeUsername ||
                            invitation.inviteePublicId,
                    })}
                >
                    <XCircle
                        size={16}
                        className={isCanceling ? "animate-pulse" : ""}
                    />
                </button>
            </div>
        </div>
    );
}
