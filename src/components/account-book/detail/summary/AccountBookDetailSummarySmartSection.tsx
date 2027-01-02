"use client";

import { Suspense } from "react";
import { useTranslations } from "next-intl";
import type { CurrencyCode } from "@/types/accountBook";
import { useAccountBookSummaryController } from "@/hooks/account-book/detail/useAccountBookSummaryController";
import AccountBookSummaryCards from "@/components/account-book/detail/AccountBookSummaryCards";
import AccountBookExpenseGoalCard from "@/components/account-book/detail/AccountBookExpenseGoalCard";
import MonthlyExpenseChart from "@/components/account-book/detail/monthly-chart/MonthlyExpenseChart";
import ExpenseRankingChart from "@/components/account-book/detail/ranking-chart/ExpenseRankingChart";
import AccountBookSpendingAnalysisSmartSection from "@/components/account-book/detail/spending-analysis/AccountBookSpendingAnalysisSmartSection";

type AccountBookDetailSummarySmartSectionProps = {
    accountBookId: number;
    selectedMonth: string;
    fallbackCurrencyCode?: CurrencyCode;
    active?: "transactions" | "fixed" | "charts" | "analysis";
};

/** 家計簿と選択月の集計、目標、支出グラフを同じ通貨表示で組み立てる。
 * 読み込み状態は取得先ごとに表示し、目標の保存はコントローラーへ委ねる。
 */
export default function AccountBookDetailSummarySmartSection({
    accountBookId,
    selectedMonth,
    fallbackCurrencyCode = "JPY",
    active = "transactions",
}: AccountBookDetailSummarySmartSectionProps) {
    const t = useTranslations("AccountBook.detail");
    const {
        accountBookSummaryQueryError,
        accountBookSummary,
        isAccountBookSummaryLoading,
        currencyCode,
        monthlyGoalAmount,
        monthlyGoal,
        isMonthlyGoalLoading,
        monthlyGoalError,
        handleSaveExpenseGoalAmount,
        monthlyChart,
        isMonthlyChartLoading,
        categoryChart,
        isCategoryChartLoading,
        storeChart,
        isStoreChartLoading
    } = useAccountBookSummaryController({
        accountBookId,
        selectedMonth,
        fallbackCurrencyCode,
    });

    return (
        <>
            <div hidden={active !== "transactions" && active !== "charts"} className={active === "charts" ? "b-chart-view" : "b-ledger-summary"}>
                {accountBookSummaryQueryError && (
                    <div className="mb-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
                        {t("summaryCards.messages.loadFailed")}
                    </div>
                )}

                <AccountBookExpenseGoalCard
                    accountBookId={accountBookId}
                    selectedMonth={selectedMonth}
                    currencyCode={currencyCode}
                    goalAmount={monthlyGoalAmount}
                    expenseAmount={monthlyGoal?.expenseAmount ?? 0}
                    isLoading={isMonthlyGoalLoading}
                    errorMessage={monthlyGoalError}
                    onSaveGoalAmount={handleSaveExpenseGoalAmount}
                />

                <AccountBookSummaryCards
                    accountBookSummary={accountBookSummary}
                    isLoading={isAccountBookSummaryLoading}
                />

                <div hidden={active !== "charts"} className="b-book-section b-monthly-chart">
                    <MonthlyExpenseChart
                        chartItems={monthlyChart?.months ?? []}
                        currencyCode={currencyCode}
                        isLoading={isMonthlyChartLoading}
                    />
                </div>

                <div className="b-ledger-ranking mt-6 mb-6 grid gap-6 lg:grid-cols-2">
                    <ExpenseRankingChart
                        key={`category-${accountBookId}-${selectedMonth}`}
                        accountBookId={accountBookId}
                        type="CATEGORY"
                        chart={categoryChart}
                        currencyCode={currencyCode}
                        isLoading={isCategoryChartLoading}
                    />

                    <ExpenseRankingChart
                        key={`store-${accountBookId}-${selectedMonth}`}
                        accountBookId={accountBookId}
                        type="STORE"
                        chart={storeChart}
                        currencyCode={currencyCode}
                        isLoading={isStoreChartLoading}
                    />
                </div>
            </div>

            <div hidden={active !== "analysis"} className="b-book-section">
                <Suspense>
                    <AccountBookSpendingAnalysisSmartSection key={accountBookId} accountBookId={accountBookId}
                        selectedMonth={selectedMonth} currencyCode={currencyCode} />
                </Suspense>
            </div>
        </>
    );
}
