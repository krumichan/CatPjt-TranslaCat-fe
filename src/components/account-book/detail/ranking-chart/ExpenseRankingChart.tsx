"use client";

import ExpenseRankingChartTooltip from "@/components/account-book/detail/ranking-chart/ExpenseRankingChartTooltip";
import RankingChartMessageCard from "@/components/account-book/detail/ranking-chart/RankingChartMessageCard";
import ExpenseRankingTransactionsModal from "@/components/account-book/detail/ranking-chart/ExpenseRankingTransactionsModal";
import { useCallback, useState } from "react";
import type {
    AccountBookRankingChartResponse,
    CurrencyCode,
} from "@/types/accountBook";
import { buildPieChartSelections, type ExpenseRankingSelection } from "@/utils/account-book/expenseRanking";
import { decimalToUnits } from "@/utils/account-book/decimalMoney";
import { useAmountFormatter } from "@/components/account-book/AccountBookCurrencyProvider";
import { useTranslations } from "next-intl";
import { Pie, PieChart, ResponsiveContainer, Sector, Tooltip } from "recharts";

type ExpenseRankingChartType = "CATEGORY" | "STORE";

type ExpenseRankingChartProps = {
    accountBookId: number;
    type: ExpenseRankingChartType;
    chart?: AccountBookRankingChartResponse;
    currencyCode: CurrencyCode;
    isLoading?: boolean;
    maxItems?: number;
};

const PIE_COLORS = [
    "#f97316",
    "#fb7185",
    "#60a5fa",
    "#34d399",
    "#a78bfa",
    "#facc15",
    "#38bdf8",
    "#f472b6",
];

type PieChartItem = ExpenseRankingSelection & {
    color: string;
    plotAmount: number;
};

/** 지정 가계부의 카테고리·매장별 지출 분포를 그린다. 선택한 조각의 그룹 식별자와 기간을 상세 거래 창에 넘긴다. */
export default function ExpenseRankingChart({
    accountBookId,
    type,
    chart,
    currencyCode,
    isLoading = false,
    maxItems = 8,
}: ExpenseRankingChartProps) {
    const formatAmount = useAmountFormatter();
    const t = useTranslations("AccountBook.detail.rankingChart");
    const [selection, setSelection] = useState<ExpenseRankingSelection | null>(null);
    const closeTransactions = useCallback(() => setSelection(null), []);

    const typeKey = type === "CATEGORY" ? "category" : "store";
    const title = t(`${typeKey}.title`);

    // 로딩을 먼저 확인해야 아직 응답이 없는 상태를 거래가 없는 기간으로 표시하지 않는다.
    if (isLoading) {
        return (
            <RankingChartMessageCard
                title={title}
                message={t("loading")}
            />
        );
    }

    if (!chart) {
        return (
            <RankingChartMessageCard
                title={title}
                message={t("empty")}
            />
        );
    }

    const periodLabel =
        chart.year && chart.month
            ? t("period.month", {
                year: chart.year,
                month: chart.month,
            })
            : t("period.all");

    const hasData = chart.items.length > 0 && decimalToUnits(chart.totalAmount) > BigInt(0);

    if (!hasData) {
        return (
            <RankingChartMessageCard
                title={title}
                message={t("empty")}
            />
        );
    }

    const chartItems: PieChartItem[] = buildPieChartSelections(
        chart.items,
        chart.totalAmount,
        maxItems,
        t("others")
    ).map((item, index) => ({
        ...item,
        color: PIE_COLORS[index % PIE_COLORS.length],
        // 그래프에 필요한 숫자 좌표만 별도로 만든다. 금액 표시와 상세 조회에는 원래 정밀도와 그룹 키를 사용한다.
        plotAmount: Number(item.amount),
    }));

    return (
        <section className="min-w-0 rounded-3xl border border-slate-200 bg-white p-3 shadow-sm dark:border-white/10 dark:bg-zinc-900/90 dark:shadow-black/30 sm:p-5">
            <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div>
                    <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                        {title}
                    </h2>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                        {t(`${typeKey}.description`, {
                            period: periodLabel,
                        })}
                    </p>
                </div>
            </div>

            <div className="grid min-w-0 grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:items-center">
                <div className="relative h-64 w-full min-w-0 sm:h-72">
                    <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                            <Tooltip
                                content={
                                    <ExpenseRankingChartTooltip
                                        currencyCode={currencyCode}
                                    />
                                }
                            />

                            <Pie
                                data={chartItems}
                                dataKey="plotAmount"
                                nameKey="name"
                                cx="50%"
                                cy="50%"
                                innerRadius="48%"
                                outerRadius="78%"
                                paddingAngle={3}
                                cornerRadius={6}
                                stroke="none"
                                shape={(props) => {
                                    const payload = props.payload as PieChartItem | undefined;

                                    return (
                                        <Sector
                                            {...props}
                                            fill={payload?.color ?? PIE_COLORS[0]}
                                        />
                                    );
                                }}
                            />
                        </PieChart>
                    </ResponsiveContainer>

                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                        <div className="w-[42%] min-w-0 break-all text-center">
                            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                                {t("total")}
                            </p>
                            <p className="mt-1 text-sm font-bold text-slate-900 dark:text-white">
                                {formatAmount(chart.totalAmount, currencyCode)}
                            </p>
                        </div>
                    </div>
                </div>

                <div className="min-w-0 space-y-2">
                    {chartItems.map((item) => (
                        <button
                            type="button"
                            key={JSON.stringify(item.groupKeys)}
                            onClick={() => setSelection(item)}
                            aria-label={t("transactions.open", { name: item.name })}
                            aria-haspopup="dialog"
                            data-testid={`ranking-${type.toLowerCase()}-item`}
                            className="flex w-full min-w-0 flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 text-left text-sm transition hover:border-orange-300 hover:bg-orange-50 focus-visible:outline-2 focus-visible:outline-orange-500 dark:border-white/10 dark:bg-white/5 dark:hover:border-orange-400/60 dark:hover:bg-orange-500/10"
                        >
                            <span className="flex min-w-0 max-w-full items-center gap-2">
                                <span
                                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                                    style={{ backgroundColor: item.color }}
                                />
                                <span className="truncate font-semibold text-slate-700 dark:text-slate-200">
                                    {item.name}
                                </span>
                            </span>

                            <span className="ml-auto min-w-0 max-w-full break-all text-right">
                                <span className="block font-bold text-slate-900 dark:text-white">
                                    {item.percentage}%
                                </span>
                                <span className="block text-xs text-slate-500 dark:text-slate-400">
                                    {formatAmount(item.amount, currencyCode)}
                                </span>
                            </span>
                        </button>
                    ))}
                </div>
            </div>
            {selection && (
                <ExpenseRankingTransactionsModal
                    accountBookId={accountBookId}
                    type={type}
                    selection={selection}
                    year={chart.year}
                    month={chart.month}
                    currencyCode={currencyCode}
                    onClose={closeTransactions}
                />
            )}
        </section>
    );
}
