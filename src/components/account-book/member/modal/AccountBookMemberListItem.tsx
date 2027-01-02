import { ServiceArt } from "@/components/service-select/ServiceArt";
import { useState } from "react";
import { ChevronDown, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";

import { AccountBookMember } from "@/types/accountBook";

type AccountBookMemberListItemProps = {
    member: AccountBookMember;
    isBusy: boolean;
    onClickRemove: (member: AccountBookMember) => void;
};

/** 所有者の行では削除操作を表示しない。 */
export default function AccountBookMemberListItem({
    member,
    isBusy,
    onClickRemove,
}: AccountBookMemberListItemProps) {
    const t = useTranslations("AccountBook.memberModal");
    const isOwner = member.role === "OWNER";

    const [expanded, setExpanded] = useState(false);
    const name = member.username || member.publicId;
    const canExpand = name.length > 16 || member.publicId.length > 18;

    // 公開 ID と表示名が同じ場合は一度だけ示す。
    const identity = (
        <>
            <span className="flex items-center gap-2">
                <span className="b-member-name">{name}</span>
                <span className="b-member-badge">{t(`roles.${member.role}`)}</span>
                {canExpand && <ChevronDown className="shrink-0" size={14} aria-hidden />}
            </span>
            {name !== member.publicId && (
                <span className="b-member-id block">{member.publicId}</span>
            )}
        </>
    );

    return (
        <div className="b-member-row">
            <ServiceArt name="tc-friends" className="b-member-art" />
            {canExpand ? (
                <button
                    type="button"
                    className="b-member-expand"
                    aria-expanded={expanded}
                    onClick={() => setExpanded(value => !value)}
                >
                    {identity}
                </button>
            ) : (
                <div className="min-w-0">{identity}</div>
            )}

            {!isOwner && (
                <button
                    type="button"
                    onClick={() => onClickRemove(member)}
                    disabled={isBusy}
                    className="tc-mini b-member-danger"
                    aria-label={t("actions.removeMemberAria", {
                        name: member.username || member.publicId,
                    })}
                >
                    <Trash2 size={16} />
                </button>
            )}
        </div>
    );
}
