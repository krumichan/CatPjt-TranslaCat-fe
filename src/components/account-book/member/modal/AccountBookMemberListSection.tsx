import { useTranslations } from "next-intl";

import { AccountBookMember } from "@/types/accountBook";
import AccountBookMemberListItem from "@/components/account-book/member/modal/AccountBookMemberListItem";

type AccountBookMemberListSectionProps = {
    members: AccountBookMember[];
    isLoading: boolean;
    isError: unknown;
    isBusy: boolean;
    onClickRemove: (member: AccountBookMember) => void;
};

/** メンバー取得の失敗と空の一覧を区別して表示する。 */
export default function AccountBookMemberListSection({
    members,
    isLoading,
    isError,
    isBusy,
    onClickRemove,
}: AccountBookMemberListSectionProps) {
    const t = useTranslations("AccountBook.memberModal");

    return (
        <section>
            <div className="b-member-caption">
                <h3>
                    {t("memberList.title")}
                </h3>

                <span>
                    {t("memberList.count", {
                        count: members.length,
                    })}
                </span>
            </div>

            {isLoading ? (
                <p className="b-member-notice">
                    {t("messages.loading")}
                </p>
            ) : isError ? (
                <p className="rounded-xl bg-red-50 px-3 py-3 text-sm text-red-500 dark:bg-red-500/10 dark:text-red-300">
                    {t("messages.loadFailed")}
                </p>
            ) : members.length === 0 ? (
                <p className="b-member-notice">
                    {t("memberList.empty")}
                </p>
            ) : (
                <div>
                    {members.map((member) => (
                        <AccountBookMemberListItem
                            key={member.id}
                            member={member}
                            isBusy={isBusy}
                            onClickRemove={onClickRemove}
                        />
                    ))}
                </div>
            )}
        </section>
    );
}
