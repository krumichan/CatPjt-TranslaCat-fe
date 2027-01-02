import Link from "next/link";
import { formatAmount } from "@/utils/account-book/formatAmount";
import { useTranslations } from "next-intl";
import { AccountBook, AccountBookCategoryGroup } from "@/types/accountBook";
import AccountBookCategorySection from "@/components/account-book/AccountBookCategorySection";
import EmptyAccountBookList from "@/components/account-book/EmptyAccountBookList";

type AccountBooksContentSectionProps = {
    isLoading: boolean;
    isError: unknown;
    categories: AccountBookCategoryGroup[];
    onEditAccountBook: (accountBook: AccountBook) => void;
    onDeleteAccountBook: (accountBook: AccountBook) => void;
    onManageMembers: (accountBook: AccountBook) => void;
};

/** 取得中の表示を優先し、完了後は分類済みの一覧を表示する。エラーがあっても渡された既存の分類は表示できる。 */
export default function AccountBooksContentSection({
    isLoading,
    isError,
    categories,
    onEditAccountBook,
    onDeleteAccountBook,
    onManageMembers,
}: AccountBooksContentSectionProps) {
    const t = useTranslations("AccountBook");

    // 最初の取得が終わる前に空結果として描画しない。
    if (isLoading) {
        return (
            <div className="rounded-3xl border border-white/70 bg-white/80 p-8 text-center text-sm font-semibold text-slate-500 shadow-lg dark:border-white/10 dark:bg-slate-950/60 dark:text-slate-300">
                {t("messages.loading")}
            </div>
        );
    }

    return (
        <>
            {isError && (
                <div className="rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm font-semibold text-red-600 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
                    {t("messages.loadFailed")}
                </div>
            )}

            {categories.length === 0 ? (
                <EmptyAccountBookList />
            ) : (
                <div className="b-ledgers">
                <section className="flex flex-col gap-6">
                    {categories.map((category) => (
                        <AccountBookCategorySection
                            key={category.id}
                            category={category}
                            onEditAccountBook={onEditAccountBook}
                            onDeleteAccountBook={onDeleteAccountBook}
                            onManageMembers={onManageMembers}
                        />
                    ))}
                </section>
                <aside className="tc-panel b-ledger-totals">
                    <h2>{t("item.expense")}</h2>
                    {/* 통화가 다른 가계부를 합산하지 않고 응답에 있는 장부별 원 금액만 쓴다. */}
                    {categories.flatMap((category) => category.accountBooks).map((book) => (
                        <Link key={book.id} href={`/account-books/${book.id}`} className="b-row">
                            <span>{book.name}</span>
                            <strong>{formatAmount(book.expenseAmount, book.currencyCode, book.currencyDecimalPlaces)}</strong>
                        </Link>
                    ))}
                </aside>
                </div>
            )}
        </>
    );
}
