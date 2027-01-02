import { createPortal } from "react-dom";
import { Pencil, X } from "lucide-react";
import { useTranslations } from "next-intl";
import {
    CurrencyCode,
} from "@/types/accountBook";
import { accountBookMonthlyGoalService } from "@/services/account-book/accountBookMonthlyGoalService";
import { useAmountFormatter } from "@/components/account-book/AccountBookCurrencyProvider";
import {useQuery} from "@/hooks/useQuery";
import {accountBookDetailQueryKeys} from "@/hooks/account-book/detail/accountBookDetailQueryKeys";

type ExpenseGoalListModalProps = {
    accountBookId: number;
    currencyCode: CurrencyCode;
    isSubmitting?: boolean;
    onClose: () => void;
    onClickEdit: (
        year: number,
        month: number,
        goalAmount: number | string
    ) => void;
};

function formatYearMonth(year: number, month: number) {
    return `${year}-${String(month).padStart(2, "0")}`;
}

/** 家計簿の保存済み月次目標をモーダルに表示する。編集時は選択した年・月と既存額を呼び出し元へ渡す。 */
export default function ExpenseGoalListModal({
    accountBookId,
    currencyCode,
    isSubmitting = false,
    onClose,
    onClickEdit,
}: ExpenseGoalListModalProps) {
    const formatAmount = useAmountFormatter();
    const t = useTranslations("AccountBook.detail.expenseGoal.listModal");

    const {
        data: monthlyGoals = [],
        isLoading,
        isError,
    } = useQuery({
        keys: accountBookDetailQueryKeys.monthlyGoalList(accountBookId),
        fetcher: (_, id) => accountBookMonthlyGoalService.listMonthlyGoals(id),
        config: {
            revalidateOnMount: true,
            revalidateIfStale: true,
            dedupingInterval: 2000,
        },
    });

    // 取得エラーと結果の有無を分け、既存の一覧を表示できる場合も取得エラーを知らせる。
    const errorMessage = isError ? t("messages.loadFailed") : null;

    return createPortal(
        <div className="tc-modal-root b-book-modal fixed inset-0 z-9999 overflow-y-auto overscroll-contain px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-4 sm:py-10">
            <button
                type="button"
                aria-label={t("actions.close")}
                onClick={onClose}
                className="tc-shade fixed inset-0 bg-black/50 backdrop-blur-sm"
            />

            <div role="dialog" aria-modal="true" aria-label={t("title")} className="tc-dialog b-book-panel overflow-y-auto relative z-10 mx-auto w-full max-w-4xl rounded-3xl border border-slate-200 bg-white p-4 sm:p-6 shadow-2xl dark:border-white/10 dark:bg-zinc-900">
                <div className="mb-6 flex items-start justify-between gap-4">
                    <div>
                        <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                            {t("title")}
                        </h2>
                        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                            {t("description")}
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-full p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-white"
                        aria-label={t("actions.close")}
                    >
                        <X size={20} />
                    </button>
                </div>

                {errorMessage && (
                    <div className="mb-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
                        {errorMessage}
                    </div>
                )}

                {isLoading ? (
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-500 dark:border-white/10 dark:bg-black/20 dark:text-slate-400">
                        {t("messages.loading")}
                    </div>
                ) : monthlyGoals.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center dark:border-white/10 dark:bg-black/20">
                        <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                            {t("empty.title")}
                        </p>
                        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                            {t("empty.description")}
                        </p>
                    </div>
                ) : (
                    <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-white/10">
                        <div className="max-w-full overflow-x-auto overscroll-x-contain">
                            <table className="b-month-goals w-full border-collapse text-sm">
                                <thead className="bg-slate-100 text-xs text-slate-500 dark:bg-white/5 dark:text-slate-400">
                                <tr>
                                    <th className="px-4 py-3 text-left font-semibold">
                                        {t("table.month")}
                                    </th>
                                    <th className="px-4 py-3 text-right font-semibold">
                                        {t("table.goalAmount")}
                                    </th>
                                    <th className="px-4 py-3 text-right font-semibold">
                                        {t("table.expenseAmount")}
                                    </th>
                                    <th className="px-4 py-3 text-right font-semibold">
                                        {t("table.remainingAmount")}
                                    </th>
                                    <th className="px-4 py-3 text-right font-semibold">
                                        {t("table.usageRate")}
                                    </th>
                                    <th className="px-4 py-3 text-right font-semibold">
                                        {t("table.manage")}
                                    </th>
                                </tr>
                                </thead>

                                <tbody className="divide-y divide-slate-200 dark:divide-white/10">
                                {monthlyGoals.map((monthlyGoal) => (
                                    <tr
                                        key={monthlyGoal.id}
                                        className="transition hover:bg-orange-50/70 dark:hover:bg-white/5"
                                    >
                                        <td data-label={t("table.month")} className="whitespace-nowrap px-4 py-3 font-semibold text-slate-700 dark:text-slate-200">
                                            {formatYearMonth(
                                                monthlyGoal.year,
                                                monthlyGoal.month
                                            )}
                                        </td>

                                        <td data-label={t("table.goalAmount")} className="whitespace-nowrap px-4 py-3 text-right font-bold text-slate-900 dark:text-white">
                                            {formatAmount(
                                                monthlyGoal.goalAmount,
                                                currencyCode
                                            )}
                                        </td>

                                        <td data-label={t("table.expenseAmount")} className="whitespace-nowrap px-4 py-3 text-right font-bold text-red-500 dark:text-red-400">
                                            {formatAmount(
                                                monthlyGoal.expenseAmount,
                                                currencyCode
                                            )}
                                        </td>

                                        <td data-label={t("table.remainingAmount")}
                                            className={`whitespace-nowrap px-4 py-3 text-right font-bold ${
                                                monthlyGoal.exceeded
                                                    ? "text-red-500 dark:text-red-400"
                                                    : "text-blue-600 dark:text-blue-400"
                                            }`}
                                        >
                                            {formatAmount(
                                                monthlyGoal.remainingAmount,
                                                currencyCode
                                            )}
                                        </td>

                                        <td data-label={t("table.usageRate")}
                                            className={`whitespace-nowrap px-4 py-3 text-right font-bold ${
                                                monthlyGoal.exceeded
                                                    ? "text-red-500 dark:text-red-400"
                                                    : "text-slate-700 dark:text-slate-200"
                                            }`}
                                        >
                                            {monthlyGoal.usageRate}%
                                        </td>

                                        <td data-label={t("table.manage")} className="whitespace-nowrap px-4 py-3 text-right">
                                            <button
                                                type="button"
                                                disabled={isSubmitting}
                                                onClick={() =>
                                                    onClickEdit(
                                                        monthlyGoal.year,
                                                        monthlyGoal.month,
                                                        monthlyGoal.goalAmount
                                                    )
                                                }
                                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-500 transition hover:border-orange-300 hover:bg-orange-50 hover:text-orange-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/10 dark:text-slate-400 dark:hover:border-orange-400/60 dark:hover:bg-orange-500/10 dark:hover:text-orange-400"
                                            >
                                                <Pencil size={13} />
                                                {t("actions.edit")}
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
            </div>
        </div>,
        document.body
    );
}
