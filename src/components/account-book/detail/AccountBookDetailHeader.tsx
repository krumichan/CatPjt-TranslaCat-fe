import Link from "next/link";
import { ArrowLeft, ChevronDown, Plus, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import { CurrencyCode } from "@/types/accountBook";
import { ReactNode, useState } from "react";
import { GuideHelpLink } from "@/components/common/GuideHelpLink";

type AccountBookDetailHeaderData = {
    id: number;
    name: string;
    description?: string | null;
    currencyCode: CurrencyCode;
};

type AccountBookDetailHeaderProps = {
    accountBook: AccountBookDetailHeaderData;
    onClickCreateTransaction: () => void;
    canManageMembers?: boolean;
    onClickManageMembers?: () => void;
    actionSlot?: ReactNode;
};

/** 가계부 이름·통화·설명과 상세 페이지 작업을 표시한다. 구성원 관리는 권한과 실행 콜백이 모두 제공될 때만 표시한다. */
export default function AccountBookDetailHeader({
    accountBook,
    onClickCreateTransaction,
    canManageMembers = false,
    onClickManageMembers,
    actionSlot,
}: AccountBookDetailHeaderProps) {
    const t = useTranslations("AccountBook.detail.header");

    const [expanded, setExpanded] = useState(false);
    const canExpand = accountBook.name.length > 20 || (accountBook.description?.length ?? 0) > 48;

    return (
        <div className="b-book-title" data-compact={canExpand && !expanded}>
            <Link
                href="/account-books"
                className="inline-flex items-center gap-2 text-sm font-semibold text-slate-500 transition dark:text-slate-400 hover:text-[var(--tc-blue)]"
            >
                <ArrowLeft size={18} />
                {t("backToList")}
            </Link>

            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 flex-[1_1_14rem]">
                    <p className="sr-only">
                        {t("eyebrow")}
                    </p>

                    <div className="flex flex-wrap items-center gap-3">
                        <h2 className="min-w-0 max-w-full [overflow-wrap:anywhere] text-base font-extrabold sm:text-xl tracking-tight text-[var(--foreground)]">
                            {canExpand ? (
                                <button
                                    type="button"
                                    className="b-book-expand"
                                    aria-expanded={expanded}
                                    onClick={() => setExpanded(value => !value)}
                                >
                                    <span>{accountBook.name}</span>
                                    <ChevronDown size={16} aria-hidden />
                                </button>
                            ) : accountBook.name}
                        </h2>

                        <span className="rounded-full bg-[var(--tc-soft)] px-3 py-1 text-xs font-semibold text-[var(--tc-blue)]">
                            {accountBook.currencyCode}
                        </span>
                        <GuideHelpLink topic="account-books" variant="text" />
                    </div>

                    {accountBook.description && (
                        <p className="b-book-description mt-2 break-words text-sm text-slate-500 dark:text-slate-400">
                            {accountBook.description}
                        </p>
                    )}
                </div>

                <div className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-2 [&_button]:whitespace-nowrap">
                    {actionSlot}

                    <button
                        type="button"
                        onClick={onClickCreateTransaction}
                        className="tc-btn tc-fill b-small b-transaction-add"
                    >
                        <Plus size={16} aria-hidden />
                        {t("createTransaction")}
                    </button>

                    {canManageMembers && onClickManageMembers && (
                        <button
                            type="button"
                            onClick={onClickManageMembers}
                            className="tc-btn b-small"
                        >
                            <Users size={16} aria-hidden />
                            {t("manageMembers")}
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}
