import { useState } from "react";
import { List, Pencil } from "lucide-react";
import { useTranslations } from "next-intl";
import { CurrencyCode } from "@/types/accountBook";
import { useAmountFormatter } from "@/components/account-book/AccountBookCurrencyProvider";
import ExpenseGoalEditModal from "@/components/account-book/detail/expense-goal/ExpenseGoalEditModal";
import ExpenseGoalEmptyState from "@/components/account-book/detail/expense-goal/ExpenseGoalEmptyState";
import ExpenseGoalProgress from "@/components/account-book/detail/expense-goal/ExpenseGoalProgress";
import ExpenseGoalSummaryGrid from "@/components/account-book/detail/expense-goal/ExpenseGoalSummaryGrid";
import { calculateExpenseGoalStatus } from "@/components/account-book/detail/expense-goal/expenseGoalUtils";
import ExpenseGoalListModal from "@/components/account-book/detail/transaction-list/ExpenseGoalListModal";
import { GuideHelpLink } from "@/components/common/GuideHelpLink";

type AccountBookExpenseGoalCardProps = {
    accountBookId: number;
    selectedMonth: string;
    currencyCode: CurrencyCode;
    goalAmount: number | string | null;
    expenseAmount: number | string;
    isLoading?: boolean;
    errorMessage?: string | null;
    onSaveGoalAmount: (
        year: number,
        month: number,
        goalAmount: number | string
    ) => void | Promise<void>;
};

/** 선택 월의 목표와 지출 상태를 보여 주고 월별 목록에서 목표를 편집할 수 있게 한다. 저장은 제공된 콜백으로 위임한다. */
export default function AccountBookExpenseGoalCard({
    accountBookId,
    selectedMonth,
    currencyCode,
    goalAmount,
    expenseAmount,
    isLoading = false,
    errorMessage,
    onSaveGoalAmount,
}: AccountBookExpenseGoalCardProps) {
    const formatAmount = useAmountFormatter();
    const t = useTranslations("AccountBook.detail.expenseGoal");

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isListModalOpen, setIsListModalOpen] = useState(false)
    const [shouldReopenListModal, setShouldReopenListModal] = useState(false);

    const [editingGoal, setEditingGoal] = useState<{
        year: number;
        month: number;
        goalAmount: number | string;
    } | null>(null);

    // 입력 금액의 계산은 공통 규칙에 위임해 카드의 잔액과 차트의 사용률이 같은 상태에서 나온다.
    const {
        normalizedGoalAmount,
        hasGoal,
        usageRate,
        progressRate,
        remainingAmount,
        exceededAmount,
        isExceeded,
    } = calculateExpenseGoalStatus(goalAmount, expenseAmount);

    const isMonthSelected = selectedMonth !== "ALL";

    // 편집 중인 목표를 비운 뒤 목록에서 시작한 편집인 경우에만 원래 목록을 다시 연다.
    const closeEditModal = () => {
        setIsModalOpen(false);
        setEditingGoal(null);

        if (shouldReopenListModal) {
            setIsListModalOpen(true);
            setShouldReopenListModal(false);
        }
    };

    // 선택한 월의 값을 저장 콜백에 전달하고 완료한 뒤 편집을 닫는다. 목록에서 편집했다면 해당 목록으로 돌아간다.
    const saveGoalAmount = async (
        year: number,
        month: number,
        savedGoalAmount: number | string
    ) => {
        await onSaveGoalAmount(year, month, savedGoalAmount);

        setIsModalOpen(false);
        setEditingGoal(null);

        if (shouldReopenListModal) {
            setIsListModalOpen(true);
            setShouldReopenListModal(false);
        }
    };

    return (
        <>
            <div className="b-ledger-goal mb-6 rounded-2xl border border-slate-200 bg-white/95 p-3 sm:p-5 shadow-[0_12px_30px_rgba(15,23,42,0.12)] backdrop-blur-md dark:border-white/10 dark:bg-zinc-800/80 dark:shadow-xl">
                <div className="mb-4 flex flex-wrap items-start justify-between gap-4">
                    <div>
                        <div className="flex items-center gap-1">
                            <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">
                                {t("title")}
                            </p>
                            <GuideHelpLink topic="account-books/goals-statistics" />
                        </div>

                        <p className="mt-1 break-all text-2xl font-bold text-slate-900 dark:text-white">
                            {hasGoal
                                ? formatAmount(
                                    normalizedGoalAmount,
                                    currencyCode
                                )
                                : t("notSet")}
                        </p>

                        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                            {!isMonthSelected
                                ? t("selectMonthGuide")
                                : hasGoal
                                    ? isExceeded
                                        ? t("exceeded", {
                                            amount: formatAmount(
                                                exceededAmount,
                                                currencyCode
                                            ),
                                        })
                                        : t("remaining", {
                                            amount: formatAmount(
                                                remainingAmount,
                                                currencyCode
                                            ),
                                        })
                                    : t("emptyGuide")}
                        </p>

                        {errorMessage && (
                            <p className="mt-2 text-sm font-medium text-red-500 dark:text-red-400">
                                {errorMessage}
                            </p>
                        )}
                    </div>

                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => setIsListModalOpen(true)}
                            disabled={isLoading}
                            className="rounded-full bg-slate-100 p-3 text-slate-500 transition hover:bg-slate-200 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-white/10 dark:text-slate-300 dark:hover:bg-white/15 dark:hover:text-white"
                            aria-label={t("actions.openList")}
                        >
                            <List size={20} />
                        </button>

                        <button
                            type="button"
                            onClick={() => {
                                setEditingGoal(null);
                                setShouldReopenListModal(false);
                                setIsModalOpen(true);
                            }}
                            disabled={isLoading || !isMonthSelected}
                            className="rounded-full bg-slate-100 p-3 text-slate-500 transition hover:bg-slate-200 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-white/10 dark:text-slate-300 dark:hover:bg-white/15 dark:hover:text-white"
                            aria-label={t("actions.open")}
                        >
                            <Pencil size={20} />
                        </button>
                    </div>
                </div>

                {hasGoal ? (
                    <>
                        <ExpenseGoalProgress
                            progressRate={progressRate}
                            usageRate={usageRate}
                            isExceeded={isExceeded}
                            usageRateLabel={t("usageRate")}
                        />

                        <ExpenseGoalSummaryGrid
                            currencyCode={currencyCode}
                            expenseAmount={expenseAmount}
                            remainingAmount={remainingAmount}
                            exceededAmount={exceededAmount}
                            isExceeded={isExceeded}
                            currentExpenseLabel={t("currentExpense")}
                            remainingAmountLabel={t("remainingAmount")}
                            exceededAmountLabel={t("exceededAmount")}
                        />
                    </>
                ) : (
                    <ExpenseGoalEmptyState
                        message={
                            isMonthSelected
                                ? t("noGoalMessage")
                                : t("selectMonthMessage")
                        }
                    />
                )}
            </div>

            {isModalOpen && (
                <ExpenseGoalEditModal
                    key={
                        editingGoal
                            ? `${editingGoal.year}-${editingGoal.month}-${editingGoal.goalAmount}`
                            : `${selectedMonth}-${goalAmount ?? "empty"}`
                    }
                    selectedMonth={
                        editingGoal
                            ? `${editingGoal.year}-${String(editingGoal.month).padStart(2, "0")}`
                            : selectedMonth
                    }
                    currencyCode={currencyCode}
                    initialGoalAmount={editingGoal ? editingGoal.goalAmount : goalAmount}
                    isSubmitting={isLoading}
                    onClose={closeEditModal}
                    onSave={saveGoalAmount}
                />
            )}

            {isListModalOpen && (
                <ExpenseGoalListModal
                    accountBookId={accountBookId}
                    currencyCode={currencyCode}
                    isSubmitting={isLoading}
                    onClose={() => setIsListModalOpen(false)}
                    onClickEdit={(year, month, goalAmount) => {
                        setEditingGoal({
                            year,
                            month,
                            goalAmount,
                        });
                        setShouldReopenListModal(true);
                        setIsListModalOpen(false);
                        setIsModalOpen(true);
                    }}
                />
            )}
        </>
    );
}
