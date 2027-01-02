"use client";

import { AccountBookCurrencyProvider } from "@/components/account-book/AccountBookCurrencyProvider";
import { useEffect, useState } from "react";
import { ServiceHeading } from "@/components/service-select/ServiceHeading";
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

const bookTabs = ["transactions", "fixed", "charts", "analysis", "members"] as const;

// 通知から開く場合は、既存の分析ダイアログと同じパネルを表示する。
function readBookTab() {
    const hash = window.location.hash;
    const tab = bookTabs.find(id => hash === `#book-${id}`);
    if (tab) return tab;

    return new URLSearchParams(window.location.search).has("spendingAnalysisJob")
        ? "analysis"
        : "transactions";
}

/** URL の家計簿を読み込み、月別の集計・固定費・明細を同じ通貨設定で表示する。
 * 取得していない家計簿については明細を描画せず、管理操作の表示は取得した権限に従う。
 */
export default function AccountBookDetailPage() {
    const t = useTranslations("AccountBook.detail");
    const book = useTranslations("AccountBook");
    const sections = useTranslations("AccountBook.sections");
    const params = useParams<{ accountBookId: string }>();

    // URL の識別子を数値に変換し、有限の値が得られた場合だけ取得キーを作る。
    const accountBookId = Number(params.accountBookId);
    const isValidAccountBookId = Number.isFinite(accountBookId);

    const [selectedTab, setActive] = useState<(typeof bookTabs)[number]>("transactions");

    // 戻る・進むと初回リンクに追従し、分析通知を既読にした後も選択中のタブを維持する。
    useEffect(() => {
        const refresh = () => setActive(readBookTab());
        const firstPaint = window.requestAnimationFrame(refresh);
        window.addEventListener("hashchange", refresh);
        window.addEventListener("popstate", refresh);

        return () => {
            window.cancelAnimationFrame(firstPaint);
            window.removeEventListener("hashchange", refresh);
            window.removeEventListener("popstate", refresh);
        };
    }, [accountBookId]);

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
    const showMembers = canManageMembers && selectedTab === "members";
    const active = selectedTab === "members" ? "transactions" : selectedTab;
    const currencyCode = accountBookDetail?.currencyCode ?? "JPY";

    return (
        <AccountBookCurrencyProvider currencyCode={currencyCode} decimalPlaces={accountBookDetail?.currencyDecimalPlaces}>
            <main className="b-book-page min-h-[calc(100vh-60px)] px-3 pt-[72px] pb-12 text-gray-800 dark:text-white sm:px-6 lg:px-8">
                <div className="mx-auto max-w-6xl">
                    <ServiceHeading art="tc-money" title={book("title")} description={book("description")} />
                    {isAccountBookDetailLoading ? (
                        <div className="mb-6 rounded-2xl border border-white/70 bg-white/80 p-6 text-sm font-semibold text-slate-500 shadow-lg dark:border-white/10 dark:bg-slate-950/60 dark:text-slate-300">
                            {t("messages.loading")}
                        </div>
                    ) : accountBookDetail ? (
                        <AccountBookDetailHeader
                            key={accountBookId}
                            accountBook={accountBookDetail}
                            onClickCreateTransaction={() => {
                                if (showMembers || active !== "transactions") window.location.hash = "book-transactions";
                                setIsCreateTransactionModalOpen(true);
                            }}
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
                                {bookTabs.filter(id => id !== "members" || canManageMembers).map((id) => (
                                    <a key={id} href={`#book-${id}`}
                                        aria-current={(showMembers ? "members" : active) === id ? "page" : undefined}>
                                        {sections(id)}
                                    </a>
                                ))}
                            </nav>

                            {/* 権限のない利用者が URL を直接開いてもメンバー情報は要求しない。 */}
                            {canManageMembers && (showMembers || isMemberModalOpen) && (
                                <AccountBookMemberManageModal
                                    key={accountBookId}
                                    accountBookId={accountBookId}
                                    accountBookName={accountBookDetail.name}
                                    inline={!isMemberModalOpen}
                                    onClose={() => setIsMemberModalOpen(false)}
                                />
                            )}

                            {/* パネル切替時にも編集中の値、選択月と取得済みデータを保持する。 */}
                            <div hidden={showMembers} className={!showMembers && active === "transactions" ? "b-ledger-columns" : undefined}>
                                <AccountBookDetailSummarySmartSection
                                    active={active}
                                    accountBookId={accountBookId}
                                    selectedMonth={selectedMonth}
                                    fallbackCurrencyCode={currencyCode}
                                />

                                <div hidden={active !== "fixed"} className="b-book-section">
                                    <AccountBookFixedCostSmartSection
                                        accountBookId={accountBookId}
                                        selectedMonth={selectedMonth}
                                        currencyCode={currencyCode}
                                    />
                                </div>

                                <div hidden={active !== "transactions" && !isCreateTransactionModalOpen} className="b-book-section b-transactions">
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
                            </div>
                        </>
                    )}
                </div>
            </main>
        </AccountBookCurrencyProvider>
    );
}
