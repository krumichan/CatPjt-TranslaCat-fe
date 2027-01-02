import {
    ArrowDownCircle,
    ArrowUpCircle,
    ReceiptText,
    Wallet,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { AccountBookSummaryResponse } from "@/types/accountBook";
import { useAmountFormatter } from "@/components/account-book/AccountBookCurrencyProvider";

type AccountBookSummaryCardsProps = {
    accountBookSummary?: AccountBookSummaryResponse;
    isLoading?: boolean;
};

/** 현재 장부 통화로 표시하고 지출·수입·잔액을 좁은 화면에서도 구분한다. */
export default function AccountBookSummaryCards({
    accountBookSummary,
    isLoading = false,
}: AccountBookSummaryCardsProps) {
    const formatAmount = useAmountFormatter();
    const t = useTranslations("AccountBook.detail.summaryCards");

    const currencyCode = accountBookSummary?.currencyCode ?? "JPY";

    const items = [
        {
            label: t("income"),
            value: accountBookSummary
                ? formatAmount(accountBookSummary.incomeAmount, currencyCode)
                : "-",
            icon: <ArrowUpCircle size={20} />,
            valueClassName: "text-blue-700 dark:text-blue-400",
        },
        {
            label: t("expense"),
            value: accountBookSummary
                ? formatAmount(accountBookSummary.expenseAmount, currencyCode)
                : "-",
            icon: <ArrowDownCircle size={20} />,
            valueClassName: "text-red-700 dark:text-red-400",
        },
        {
            label: t("balance"),
            value: accountBookSummary
                ? formatAmount(accountBookSummary.balance, currencyCode)
                : "-",
            icon: <Wallet size={20} />,
            valueClassName: "text-slate-900 dark:text-white",
        },
        {
            label: t("transactions"),
            value: accountBookSummary
                ? t("transactionCount", {
                    count: accountBookSummary.transactionCount,
                })
                : "-",
            icon: <ReceiptText size={20} />,
            valueClassName: "text-slate-900 dark:text-white",
        },
    ];

    return (
        <div className={`b-amounts mb-6 grid gap-3 ${items.some(({ value }) => String(value).length > 12) ? "grid-cols-1 md:grid-cols-2" : "grid-cols-2 lg:grid-cols-4"}`}>
            {items.map((item) => (
                <div
                    key={item.label}
                    className="min-w-0 rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-sm dark:border-white/10 dark:bg-[#192c3f]"
                >
                    <div className="mb-3 flex items-center justify-between text-slate-400">
                        <span className="text-sm font-semibold text-slate-500 dark:text-slate-400">
                            {item.label}
                        </span>
                        {item.icon}
                    </div>

                    <p
                        className={`[overflow-wrap:anywhere] text-lg font-bold tabular-nums lg:text-xl ${isLoading ? "animate-pulse text-slate-300" : item.valueClassName
                            }`}
                    >
                        {isLoading ? "..." : item.value}
                    </p>
                </div>
            ))}
        </div>
    );
}
