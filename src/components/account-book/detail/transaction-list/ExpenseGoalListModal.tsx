import { createPortal } from "react-dom";
import { ChevronRight, Target, X } from "lucide-react";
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

// 月別一覧に表示する年月をゼロ埋めする。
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

            <div role="dialog" aria-modal="true" aria-label={t("title")}
                className="tc-dialog b-book-panel b-ledger-sheet">
                <header>
                    <h2>{t("title")}</h2>
                    <button type="button" onClick={onClose} aria-label={t("actions.close")}>
                        <X size={20} aria-hidden />
                    </button>
                </header>
                <div className="b-ledger-fields">
                    <p className="b-ledger-hint">{t("description")}</p>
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
                        <ul className="b-goal-list">
                            {monthlyGoals.map((goal) => (
                                <li key={goal.id}>
                                    <button type="button" className="b-goal-link" disabled={isSubmitting}
                                        title={t("actions.edit")}
                                        onClick={() => onClickEdit(goal.year, goal.month, goal.goalAmount)}>
                                        <Target size={20} aria-hidden />
                                        <span>
                                            <strong>{formatYearMonth(goal.year, goal.month)}</strong>
                                            <span>
                                                <span className="sr-only">{t("table.goalAmount")} </span>
                                                {formatAmount(goal.goalAmount, currencyCode)}
                                            </span>
                                        </span>
                                        <span className="sr-only">{t("actions.edit")}</span>
                                        <ChevronRight size={17} aria-hidden />
                                    </button>
                                    <dl className="b-goal-stats">
                                        <div>
                                            <dt>{t("table.expenseAmount")}</dt>
                                            <dd>{formatAmount(goal.expenseAmount, currencyCode)}</dd>
                                        </div>
                                        <div data-exceeded={goal.exceeded}>
                                            <dt>{t("table.remainingAmount")}</dt>
                                            <dd>{formatAmount(goal.remainingAmount, currencyCode)}</dd>
                                        </div>
                                        <div data-exceeded={goal.exceeded}>
                                            <dt>{t("table.usageRate")}</dt>
                                            <dd>{goal.usageRate}%</dd>
                                        </div>
                                    </dl>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            </div>
        </div>,
        document.body
    );
}
