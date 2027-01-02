"use client";

import { AccountBookCurrencyProvider } from "@/components/account-book/AccountBookCurrencyProvider";
import { useState } from "react";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import AccountBookDetailHeader from "@/components/account-book/detail/AccountBookDetailHeader";
import AccountBookDetailSummarySmartSection from "@/components/account-book/detail/summary/AccountBookDetailSummarySmartSection";
import AccountBookFixedCostSmartSection from "@/components/account-book/detail/fixed-cost/AccountBookFixedCostSmartSection";
import AccountBookTransactionSmartSection from "@/components/account-book/detail/transaction/AccountBookTransactionSmartSection";
import AccountBookMemberManageModal from "@/components/account-book/member/modal/AccountBookMemberManageModal";
import { useQuery } from "@/hooks/useQuery";
import { accountBookService } from "@/services/account-book/accountBookService";
import { accountBookDetailQueryKeys } from "@/hooks/account-book/detail/accountBookDetailQueryKeys";
import { getCurrentMonthValue } from "@/utils/account-book/detail/month";
import { canManageAccountBookMembers } from "@/utils/account-book/accountBookPermission";
import AccountBookLeaveSmartAction from "@/components/account-book/detail/leave/AccountBookLeaveSmartAction";

/** URL の家計簿を読み込み、月別の集計・固定費・明細を同じ通貨設定で表示する。
 * 取得していない家計簿については明細を描画せず、管理操作の表示は取得した権限に従う。
 */
export default function AccountBookDetailPage() {
    const t = useTranslations("AccountBook.detail");
    const sections = useTranslations("AccountBook.sections");
    const params = useParams<{ accountBookId: string }>();

    // URL の識別子を数値に変換し、有限の値が得られた場合だけ取得キーを作る。
    const accountBookId = Number(params.accountBookId);
    const isValidAccountBookId = Number.isFinite(accountBookId);

    const [selectedMonth, setSelectedMonth] = useState(getCurrentMonthValue);
    const [isCreateTransactionModalOpen, setIsCreateTransactionModalOpen] =
        useState(false);
    const [isMemberModalOpen, setIsMemberModalOpen] = useState(false);

    const {
        data: accountBookDetail,
        isLoading: isAccountBookDetailLoading,
    } = useQuery({
        keys: isValidAccountBookId
            ? accountBookDetailQueryKeys.detail(accountBookId)
            : null,
        fetcher: (_, accountBookId) => accountBookService.get(accountBookId),
        config: {
            revalidateOnMount: true,
            revalidateIfStale: true,
            dedupingInterval: 2000,
        },
    });

    // 所有権と通貨精度は取得済みの家計簿から確定し、子セクション間で同じ値を使う。
    const canManageMembers = canManageAccountBookMembers(accountBookDetail);
    const currencyCode = accountBookDetail?.currencyCode ?? "JPY";

    return (
        <AccountBookCurrencyProvider currencyCode={currencyCode} decimalPlaces={accountBookDetail?.currencyDecimalPlaces}>
            <main className="min-h-[calc(100vh-60px)] px-4 pt-24 pb-12 text-gray-800 dark:text-white sm:px-6 lg:px-8">
                <div className="mx-auto max-w-5xl">
                    {isAccountBookDetailLoading ? (
                        <div className="mb-6 rounded-2xl border border-white/70 bg-white/80 p-6 text-sm font-semibold text-slate-500 shadow-lg dark:border-white/10 dark:bg-slate-950/60 dark:text-slate-300">
                            {t("messages.loading")}
                        </div>
                    ) : accountBookDetail ? (
                        <AccountBookDetailHeader
                            accountBook={accountBookDetail}
                            onClickCreateTransaction={() =>
                                setIsCreateTransactionModalOpen(true)
                            }
                            canManageMembers={canManageMembers}
                            onClickManageMembers={() => setIsMemberModalOpen(true)}
                            actionSlot={
                                <AccountBookLeaveSmartAction
                                    accountBookId={accountBookId}
                                    accountBookName={accountBookDetail.name}
                                    myRole={accountBookDetail.myRole}
                                />
                            }
                        />
                    ) : (
                        <div className="mb-6 rounded-2xl border border-red-200 bg-red-50 p-6 text-sm font-semibold text-red-600 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
                            {t("messages.loadFailed")}
                        </div>
                    )}

                    {isValidAccountBookId && accountBookDetail && (
                        <>
                            <nav className="tc-tabs b-book-links mb-4" aria-label={accountBookDetail.name}>
                                {(["transactions", "fixed", "charts", "analysis"] as const).map((id) => (
                                    <a key={id} href={`#book-${id}`}>{sections(id)}</a>
                                ))}
                                {canManageMembers && (
                                    <button type="button" onClick={() => setIsMemberModalOpen(true)}>
                                        {sections("members")}
                                    </button>
                                )}
                            </nav>

                            <AccountBookDetailSummarySmartSection
                                accountBookId={accountBookId}
                                selectedMonth={selectedMonth}
                                fallbackCurrencyCode={currencyCode}
                            />

                            <div id="book-fixed" className="b-book-section">
                                <AccountBookFixedCostSmartSection
                                    accountBookId={accountBookId}
                                    selectedMonth={selectedMonth}
                                    currencyCode={currencyCode}
                                />
                            </div>

                            <div id="book-transactions" className="b-book-section">
                                <AccountBookTransactionSmartSection
                                    accountBookId={accountBookId}
                                    selectedMonth={selectedMonth}
                                    currencyCode={currencyCode}
                                    isCreateModalOpen={isCreateTransactionModalOpen}
                                    onCloseCreateModal={() =>
                                        setIsCreateTransactionModalOpen(false)
                                    }
                                    onChangeSelectedMonth={setSelectedMonth}
                                />
                            </div>
                        </>
                    )}
                </div>
            </main>

            {isMemberModalOpen && accountBookDetail && (
                <AccountBookMemberManageModal
                    accountBookId={accountBookId}
                    accountBookName={accountBookDetail.name}
                    onClose={() => setIsMemberModalOpen(false)}
                />
            )}
        </AccountBookCurrencyProvider>
    );
}
