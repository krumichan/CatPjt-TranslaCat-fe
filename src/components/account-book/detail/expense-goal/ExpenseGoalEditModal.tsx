import ExpenseGoalAmountInput from "@/components/account-book/detail/expense-goal/ExpenseGoalAmountInput";
import ExpenseGoalYearMonthInput from "@/components/account-book/detail/expense-goal/ExpenseGoalYearMonthInput";
import type { CurrencyCode } from "@/types/accountBook";
import { getDefaultYearMonth } from "@/utils/account-book/expenseGoalForm";
import { parsePositiveDecimalInput } from "@/utils/account-book/decimalInput";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import type { SyntheticEvent } from "react";
import { useState } from "react";
import { createPortal } from "react-dom";
import { GuideHelpLink } from "@/components/common/GuideHelpLink";

type ExpenseGoalEditModalProps = {
    selectedMonth: string;
    currencyCode: CurrencyCode;
    initialGoalAmount: number | string | null;
    isSubmitting?: boolean;
    onClose: () => void;
    onSave: (
        year: number,
        month: number,
        goalAmount: number | string
    ) => void | Promise<void>;
};

/** 선택 기간의 초기값으로 지출 목표 편집 창을 연다. 연월과 양수 금액을 모두 검증한 뒤 onSave에 정규화한 값을 넘긴다. */
export default function ExpenseGoalEditModal({
    selectedMonth,
    currencyCode,
    initialGoalAmount,
    isSubmitting = false,
    onClose,
    onSave,
}: ExpenseGoalEditModalProps) {
    const t = useTranslations("AccountBook.detail.expenseGoal.modal");

    const initialYearMonth = getDefaultYearMonth(selectedMonth);

    const [targetYear, setTargetYear] = useState(initialYearMonth.year);
    const [targetMonth, setTargetMonth] = useState(initialYearMonth.month);
    const [goalAmount, setGoalAmount] = useState(
        initialGoalAmount ? String(initialGoalAmount) : ""
    );

    // 브라우저 기본 제출을 멈추고 연월·금액을 검사한다. 오류가 있으면 해당 항목을 안내하고 저장 콜백을 호출하지 않는다.
    const handleSubmit = async (event: SyntheticEvent<HTMLFormElement>) => {
        event.preventDefault();

        if (targetYear.length !== 4) {
            alert(t("validation.targetYearRequired"));
            return;
        }

        // 자리수가 맞을 때만 숫자로 읽고, 그다음 고정된 연도와 월 범위를 확인한다.
        const parsedYear = Number(targetYear);
        const parsedMonth = Number(targetMonth);

        if (
            Number.isNaN(parsedYear) ||
            parsedYear < 2000 ||
            parsedYear > 9999
        ) {
            alert(t("validation.targetYearRequired"));
            return;
        }

        if (
            Number.isNaN(parsedMonth) ||
            parsedMonth < 1 ||
            parsedMonth > 12
        ) {
            alert(t("validation.targetMonthRequired"));
            return;
        }

        // 연월 검증을 끝낸 후 금액의 빈 입력과 숫자 계약을 구별한다. 양수 문자열은 정밀도를 유지해 전달한다.
        const trimmedGoalAmount = goalAmount.trim();

        if (!trimmedGoalAmount) {
            alert(t("validation.required"));
            return;
        }

        const parsedGoalAmount = parsePositiveDecimalInput(trimmedGoalAmount);

        if (parsedGoalAmount === null) {
            alert(t("validation.positiveNumber"));
            return;
        }

        await onSave(parsedYear, parsedMonth, parsedGoalAmount);
    };

    return createPortal(
        <div className="fixed inset-0 z-9999 overflow-y-auto overscroll-contain px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-4 sm:py-10">
            <button
                type="button"
                aria-label={t("actions.close")}
                onClick={onClose}
                className="fixed inset-0 bg-black/50 backdrop-blur-sm"
            />

            <div className="relative z-10 mx-auto w-full max-w-md rounded-3xl border border-slate-200 bg-white p-4 sm:p-6 shadow-2xl dark:border-white/10 dark:bg-zinc-900">
                <div className="mb-6 flex items-start justify-between gap-4">
                    <div>
                        <div className="flex items-center gap-1">
                            <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                                {t("title")}
                            </h2>
                            <GuideHelpLink topic="account-books/goals-statistics" />
                        </div>
                        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                            {t("description", {
                                year: targetYear,
                                month: Number(targetMonth || 1),
                            })}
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

                <form onSubmit={handleSubmit} className="space-y-5">
                    <div>
                        <label className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                            {t("fields.targetMonth")}
                        </label>

                        <ExpenseGoalYearMonthInput
                            year={targetYear}
                            month={targetMonth}
                            yearSuffix={t("fields.yearSuffix")}
                            monthSuffix={t("fields.monthSuffix")}
                            onChangeYear={setTargetYear}
                            onChangeMonth={setTargetMonth}
                        />
                    </div>

                    <div>
                        <label className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                            {t("fields.goalAmount")}
                        </label>

                        <ExpenseGoalAmountInput
                            currencyCode={currencyCode}
                            value={goalAmount}
                            placeholder={t("placeholders.goalAmount")}
                            onChange={setGoalAmount}
                        />
                    </div>

                    <div className="flex gap-3 pt-2">
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={isSubmitting}
                            className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-bold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
                        >
                            {t("actions.cancel")}
                        </button>

                        <button
                            type="submit"
                            disabled={isSubmitting}
                            className="flex-1 rounded-xl bg-orange-500 px-4 py-3 text-sm font-bold text-white transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            {isSubmitting
                                ? t("actions.saving")
                                : t("actions.save")}
                        </button>
                    </div>
                </form>
            </div>
        </div>,
        document.body
    );
}
