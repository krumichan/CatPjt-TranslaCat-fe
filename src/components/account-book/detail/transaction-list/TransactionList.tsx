import { useState } from "react";
import { useTranslations } from "next-intl";
import {
    AccountBookTransaction,
    CurrencyCode,
} from "@/types/accountBook";
import TransactionCardView from "@/components/account-book/detail/transaction-list/TransactionCardView";
import TransactionTableView from "@/components/account-book/detail/transaction-list/TransactionTableView";
import TransactionViewToggle, {
    TransactionViewMode,
} from "@/components/account-book/detail/transaction-list/TransactionViewToggle";
import TransactionPagination from "@/components/account-book/detail/transaction-list/TransactionPagination";
import { GuideHelpLink } from "@/components/common/GuideHelpLink";

type TransactionListProps = {
    transactions: AccountBookTransaction[];
    currencyCode: CurrencyCode;
    onClickEditTransaction?: (transaction: AccountBookTransaction) => void;
    onClickDetailTransaction: (transaction: AccountBookTransaction) => void;
    onClickDeleteTransaction?: (transaction: AccountBookTransaction) => void;
    isLoading?: boolean;
    totalElements?: number;
    viewMode?: TransactionViewMode;
    onChangeViewMode?: (mode: TransactionViewMode) => void;

    page: number;
    totalPages: number;
    onChangePage: (page: number) => void;
};

/** 表示中の明細をカードまたは表で描画し、ページ変更を親へ渡す。
 * 表示方式は親の指定を優先し、編集・削除コールバックがない場合は読み取り専用として使える。
 */
export default function TransactionList({
    transactions,
    currencyCode,
    onClickEditTransaction,
    onClickDetailTransaction,
    onClickDeleteTransaction,
    isLoading = false,
    totalElements,
    viewMode: controlledViewMode,
    onChangeViewMode,
    page,
    totalPages,
    onChangePage,
}: TransactionListProps) {
    const t = useTranslations("AccountBook.detail.transactionList");

    const [localViewMode, setLocalViewMode] =
        useState<TransactionViewMode>("CARD");
    const viewMode = controlledViewMode ?? localViewMode;

    // 取得前と確定済みの空結果を区別する。再取得中も既に届いている明細は消さない。
    if (isLoading && transactions.length === 0) {
        return (
            <div className="min-h-40 rounded-2xl border border-slate-200 bg-white/95 shadow-[0_12px_30px_rgba(15,23,42,0.10)] backdrop-blur-md dark:border-slate-700 dark:bg-slate-900/80" />
        );
    }

    if (!isLoading && transactions.length === 0) {
        return (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white/95 p-10 text-center shadow-[0_12px_30px_rgba(15,23,42,0.10)] backdrop-blur-md dark:border-slate-700 dark:bg-slate-900/80">
                <p className="text-base font-semibold">
                    {t("empty.title")}
                </p>
                <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                    {t("empty.description")}
                </p>
                <GuideHelpLink topic="account-books/transactions" variant="text" className="mt-3" />
            </div>
        );
    }

    return (
        <section className="min-w-0 space-y-4" data-testid="account-book-transactions">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <div className="flex items-center gap-1">
                        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                            {t("title")}
                        </h2>
                        <GuideHelpLink topic="account-books/transactions" />
                    </div>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                        {t("count", { count: totalElements ?? transactions.length })}
                    </p>
                </div>

                <TransactionViewToggle
                    viewMode={viewMode}
                    onChangeViewMode={onChangeViewMode ?? setLocalViewMode}
                    t={t}
                />
            </div>

            {viewMode === "CARD" ? (
                <TransactionCardView
                    transactions={transactions}
                    currencyCode={currencyCode}
                    onClickEditTransaction={onClickEditTransaction}
                    onClickDetailTransaction={onClickDetailTransaction}
                    onClickDeleteTransaction={onClickDeleteTransaction}
                />
            ) : (
                <TransactionTableView
                    transactions={transactions}
                    currencyCode={currencyCode}
                    onClickEditTransaction={onClickEditTransaction}
                    onClickDetailTransaction={onClickDetailTransaction}
                    onClickDeleteTransaction={onClickDeleteTransaction}
                    t={t}
                />
            )}

            <TransactionPagination
                page={page}
                totalPages={totalPages}
                isLoading={isLoading}
                previousLabel={t("pagination.previous")}
                nextLabel={t("pagination.next")}
                onChangePage={onChangePage}
            />
        </section>
    );
}
