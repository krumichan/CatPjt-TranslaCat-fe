import Link from "next/link";
import { ArrowLeft, Plus, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import { CurrencyCode } from "@/types/accountBook";
import { ReactNode } from "react";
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

    return (
        <div className="mb-6">
            <Link
                href="/account-books"
                className="mb-5 inline-flex items-center gap-2 text-sm font-semibold text-slate-500 transition hover:text-orange-500 dark:text-slate-400 dark:hover:text-orange-400"
            >
                <ArrowLeft size={18} />
                {t("backToList")}
            </Link>

            <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                <div className="min-w-0">
                    <p className="mb-2 text-sm font-semibold text-orange-700 dark:text-orange-300">
                        {t("eyebrow")}
                    </p>

                    <div className="flex flex-wrap items-center gap-3">
                        <h1 className="min-w-0 break-all text-2xl font-bold sm:text-3xl tracking-tight text-gray-900 dark:text-white">
                            {accountBook.name}
                        </h1>

                        <span className="rounded-full bg-orange-100 px-3 py-1 text-xs font-semibold text-orange-600 dark:bg-orange-500/10 dark:text-orange-400">
                            {accountBook.currencyCode}
                        </span>
                        <GuideHelpLink topic="account-books" variant="text" />
                    </div>

                    {accountBook.description && (
                        <p className="mt-2 break-words text-sm text-slate-500 dark:text-slate-400">
                            {accountBook.description}
                        </p>
                    )}
                </div>

                <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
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
