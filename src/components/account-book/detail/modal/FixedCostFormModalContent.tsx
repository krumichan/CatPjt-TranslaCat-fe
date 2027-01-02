"use client";

import { Choice } from "@/components/common/Choice";
import type { FixedCostFormModalProps } from "@/components/account-book/detail/modal/FixedCostFormModal.types";
import {
    DIRECT_INPUT_VALUE,
    STORE_NONE_VALUE,
    getInitialValues,
    isEndMonthBeforeStartMonth,
    isValidYearMonth,
} from "@/utils/account-book/fixedCostForm";
import { useAmountFormatter } from "@/components/account-book/AccountBookCurrencyProvider";
import { isPositiveDecimal } from "@/utils/account-book/decimalInput";
import { Check, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { SyntheticEvent, useMemo, useState } from "react";
import { GuideHelpLink } from "@/components/common/GuideHelpLink";

/** 고정비 초안을 편집하고 검증된 값만 부모의 비동기 저장 콜백에 전달한다.
 * 저장에 성공할 때만 닫으며, 생성과 각 편집 대상을 구분해 마운트하는 책임은 호출자에게 있다.
 */
export function FixedCostFormModalContent({
    fixedCost,
    currencyCode,
    categoryOptions,
    storeOptions,
    onClose,
    onSubmit,
}: FixedCostFormModalProps) {
    const formatAmount = useAmountFormatter();
    const t = useTranslations("AccountBook.detail.fixedCost.modal");
    const isEditMode = !!fixedCost;

    // 처음 렌더할 때 기존 고정비를 선택 목록에 맞춰 해석해 입력의 시작값을 고정한다.
    const initialValues = getInitialValues(
        fixedCost,
        categoryOptions,
        storeOptions
    );

    const [title, setTitle] = useState(initialValues.title);
    const [storeName, setStoreName] = useState(initialValues.storeName);
    const [directStoreName, setDirectStoreName] = useState(
        initialValues.directStoreName
    );
    const [category, setCategory] = useState(initialValues.category);
    const [directCategory, setDirectCategory] = useState(
        initialValues.directCategory
    );
    const [amount, setAmount] = useState(initialValues.amount);
    const [paymentDay, setPaymentDay] = useState(initialValues.paymentDay);
    const [startYear, setStartYear] = useState(initialValues.startYear);
    const [startMonth, setStartMonth] = useState(initialValues.startMonth);
    const [endYear, setEndYear] = useState(initialValues.endYear);
    const [endMonth, setEndMonth] = useState(initialValues.endMonth);
    const [memo, setMemo] = useState(initialValues.memo);
    const [isSubmitting, setIsSubmitting] = useState(false);

    // 선택 항목과 직접 입력을 저장용 문자열로 합친 뒤 필수 필드와 날짜를 판정한다.
    const selectedCategory =
        category || categoryOptions[0]?.name || DIRECT_INPUT_VALUE;

    const isDirectStoreInput = storeName === DIRECT_INPUT_VALUE;
    const isDirectCategoryInput = selectedCategory === DIRECT_INPUT_VALUE;

    const finalStoreName = isDirectStoreInput
        ? directStoreName.trim()
        : storeName === STORE_NONE_VALUE
            ? ""
            : storeName.trim();

    const finalCategory = isDirectCategoryInput
        ? directCategory.trim()
        : selectedCategory.trim();

    // 종료일은 선택 사항이지만 일부라도 입력했다면 연월이 모두 맞고 시작일 이후여야 한다.
    const hasEndMonth =
        endYear.trim().length > 0 || endMonth.trim().length > 0;

    const isValidEndMonth =
        !hasEndMonth || isValidYearMonth(endYear, endMonth);

    const isEndBeforeStart =
        hasEndMonth &&
        isEndMonthBeforeStartMonth(
            startYear,
            startMonth,
            endYear,
            endMonth
        );

    const canSubmit = useMemo(() => {
        return (
            title.trim().length > 0 &&
            finalCategory.length > 0 &&
            isPositiveDecimal(amount) &&
            Number(paymentDay) >= 1 &&
            Number(paymentDay) <= 31 &&
            isValidYearMonth(startYear, startMonth) &&
            isValidEndMonth &&
            !isEndBeforeStart &&
            !isSubmitting
        );
    }, [
        title,
        finalCategory,
        amount,
        paymentDay,
        startYear,
        startMonth,
        isValidEndMonth,
        isEndBeforeStart,
        isSubmitting,
    ]);

    /** 기본 폼 제출을 막고 현재 초안을 저장한다. 부모 콜백 실패 시 초안을 유지하고 제출 잠금만 해제한다. */
    const handleSubmit = async (event: SyntheticEvent<HTMLFormElement>) => {
        event.preventDefault();

        if (!canSubmit) {
            return;
        }

        // 저장이 진행되는 동안 재제출을 막고, 선택하지 않은 값을 API의 null 계약에 맞춘다.
        try {
            setIsSubmitting(true);

            await onSubmit({
                title: title.trim(),
                storeName: finalStoreName || null,
                category: finalCategory,
                amount: amount.trim(),
                paymentDay: Number(paymentDay),
                startYear: Number(startYear),
                startMonth: Number(startMonth),
                endYear: hasEndMonth ? Number(endYear) : null,
                endMonth: hasEndMonth ? Number(endMonth) : null,
                memo: memo.trim() || null,
            });

            onClose();
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="tc-modal-root b-book-modal fixed inset-0 z-9999 overflow-y-auto overscroll-contain px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-4 sm:py-10">
            <button
                type="button"
                aria-label={t("actions.close")}
                onClick={onClose}
                className="tc-shade fixed inset-0 bg-black/50 backdrop-blur-sm"
            />

            <div role="dialog" aria-modal="true" aria-label={isEditMode ? t("editTitle") : t("title")}
                className="tc-dialog b-book-panel b-ledger-sheet b-recurring-form">
                <header>
                    <div className="b-ledger-heading">
                        <h2>{isEditMode ? t("editTitle") : t("title")}</h2>
                        <GuideHelpLink topic="account-books/fixed-costs" />
                    </div>
                    <button type="button" aria-label={t("actions.close")} onClick={onClose}>
                        <X size={20} aria-hidden />
                    </button>
                </header>
                <form onSubmit={handleSubmit}>
                    <div className="b-ledger-fields space-y-5">
                        <p className="b-ledger-hint">
                            {isEditMode ? t("editDescription") : t("description")}
                        </p>
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div>
                                <label className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                                    {t("fields.title")}{" "}
                                    <span className="text-[var(--tc-blue)]">*</span>
                                </label>

                                <input
                                    aria-label={t("fields.title")}
                                    value={title}
                                    onChange={(event) =>
                                        setTitle(event.target.value)
                                    }
                                    placeholder={t("placeholders.title")}
                                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-sm text-gray-800 outline-none transition placeholder:text-slate-400 focus:border-orange-400 focus:bg-white focus:ring-2 focus:ring-orange-200 dark:border-white/10 dark:bg-black/30 dark:text-white dark:placeholder:text-gray-500 dark:focus:bg-black/40 dark:focus:ring-orange-500/20"
                                />
                            </div>

                            <div>
                                <label className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                                    {t("fields.storeName")}
                                </label>

                                <Choice
                                    aria-label={t("fields.storeName")}
                                    value={storeName}
                                    onChange={(event) =>
                                        setStoreName(event.target.value)
                                    }
                                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-sm text-gray-800 outline-none transition focus:border-orange-400 focus:bg-white focus:ring-2 focus:ring-orange-200 dark:border-white/10 dark:bg-black/30 dark:text-white dark:focus:bg-black/40 dark:focus:ring-orange-500/20 [&>option]:bg-white [&>option]:text-gray-800 dark:[&>option]:bg-zinc-900 dark:[&>option]:text-white"
                                >
                                    <option value={STORE_NONE_VALUE}>
                                        {t("options.none")}
                                    </option>

                                    {storeOptions.map((store) => (
                                        <option
                                            key={store.storeName}
                                            value={store.storeName}
                                        >
                                            {store.storeName}
                                        </option>
                                    ))}

                                    <option value={DIRECT_INPUT_VALUE}>
                                        {t("options.directInput")}
                                    </option>
                                </Choice>

                                {isDirectStoreInput && (
                                    <input
                                        aria-label={t("fields.storeName")}
                                        value={directStoreName}
                                        onChange={(event) =>
                                            setDirectStoreName(event.target.value)
                                        }
                                        placeholder={t("placeholders.storeName")}
                                        className="mt-3 w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-sm text-gray-800 outline-none transition placeholder:text-slate-400 focus:border-orange-400 focus:bg-white focus:ring-2 focus:ring-orange-200 dark:border-white/10 dark:bg-black/30 dark:text-white dark:placeholder:text-gray-500 dark:focus:bg-black/40 dark:focus:ring-orange-500/20"
                                    />
                                )}
                            </div>
                        </div>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div>
                                <label className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                                    {t("fields.category")}{" "}
                                    <span className="text-[var(--tc-blue)]">*</span>
                                </label>

                                <Choice
                                    aria-label={t("fields.category")}
                                    value={selectedCategory}
                                    onChange={(event) =>
                                        setCategory(event.target.value)
                                    }
                                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-sm text-gray-800 outline-none transition focus:border-orange-400 focus:bg-white focus:ring-2 focus:ring-orange-200 dark:border-white/10 dark:bg-black/30 dark:text-white dark:focus:bg-black/40 dark:focus:ring-orange-500/20 [&>option]:bg-white [&>option]:text-gray-800 dark:[&>option]:bg-zinc-900 dark:[&>option]:text-white"
                                >
                                    {categoryOptions.map((category) => (
                                        <option
                                            key={category.id}
                                            value={category.name}
                                        >
                                            {category.name}
                                        </option>
                                    ))}

                                    <option value={DIRECT_INPUT_VALUE}>
                                        {t("options.directInput")}
                                    </option>
                                </Choice>

                                {isDirectCategoryInput && (
                                    <input
                                        aria-label={t("fields.category")}
                                        value={directCategory}
                                        onChange={(event) =>
                                            setDirectCategory(event.target.value)
                                        }
                                        placeholder={t("placeholders.category")}
                                        className="mt-3 w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-sm text-gray-800 outline-none transition placeholder:text-slate-400 focus:border-orange-400 focus:bg-white focus:ring-2 focus:ring-orange-200 dark:border-white/10 dark:bg-black/30 dark:text-white dark:placeholder:text-gray-500 dark:focus:bg-black/40 dark:focus:ring-orange-500/20"
                                    />
                                )}
                            </div>

                            <div>
                                <label className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                                    {t("fields.amount")}{" "}
                                    <span className="text-[var(--tc-blue)]">*</span>
                                </label>

                                <input
                                    aria-label={t("fields.amount")}
                                    value={amount}
                                    onChange={(event) =>
                                        setAmount(event.target.value)
                                    }
                                    type="number"
                                    min="0"
                                    step="any"
                                    inputMode="decimal"
                                    placeholder="0"
                                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-sm text-gray-800 outline-none transition placeholder:text-slate-400 focus:border-orange-400 focus:bg-white focus:ring-2 focus:ring-orange-200 dark:border-white/10 dark:bg-black/30 dark:text-white dark:placeholder:text-gray-500 dark:focus:bg-black/40 dark:focus:ring-orange-500/20"
                                />

                                {isPositiveDecimal(amount) && (
                                    <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                                        {t("displayAmount")}{" "}
                                        {formatAmount(amount, currencyCode)}
                                    </p>
                                )}
                            </div>
                        </div>

                        <div className="b-period-start">
                            <div>
                                <label className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                                    {t("fields.paymentDay")}{" "}
                                    <span className="text-[var(--tc-blue)]">*</span>
                                </label>

                                <input
                                    aria-label={t("fields.paymentDay")}
                                    value={paymentDay}
                                    onChange={(event) =>
                                        setPaymentDay(event.target.value)
                                    }
                                    type="number"
                                    min="1"
                                    max="31"
                                    inputMode="numeric"
                                    placeholder="25"
                                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-sm text-gray-800 outline-none transition placeholder:text-slate-400 focus:border-orange-400 focus:bg-white focus:ring-2 focus:ring-orange-200 dark:border-white/10 dark:bg-black/30 dark:text-white dark:placeholder:text-gray-500 dark:focus:bg-black/40 dark:focus:ring-orange-500/20"
                                />
                            </div>

                            <div>
                                <label className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                                    {t("fields.startYear")}{" "}
                                    <span className="text-[var(--tc-blue)]">*</span>
                                </label>

                                <input
                                    aria-label={t("fields.startYear")}
                                    value={startYear}
                                    onChange={(event) =>
                                        setStartYear(event.target.value)
                                    }
                                    type="number"
                                    min="2000"
                                    max="9999"
                                    inputMode="numeric"
                                    placeholder="2026"
                                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-sm text-gray-800 outline-none transition placeholder:text-slate-400 focus:border-orange-400 focus:bg-white focus:ring-2 focus:ring-orange-200 dark:border-white/10 dark:bg-black/30 dark:text-white dark:placeholder:text-gray-500 dark:focus:bg-black/40 dark:focus:ring-orange-500/20"
                                />
                            </div>

                            <div>
                                <label className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                                    {t("fields.startMonth")}{" "}
                                    <span className="text-[var(--tc-blue)]">*</span>
                                </label>

                                <input
                                    aria-label={t("fields.startMonth")}
                                    value={startMonth}
                                    onChange={(event) =>
                                        setStartMonth(event.target.value)
                                    }
                                    type="number"
                                    min="1"
                                    max="12"
                                    inputMode="numeric"
                                    placeholder="6"
                                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-sm text-gray-800 outline-none transition placeholder:text-slate-400 focus:border-orange-400 focus:bg-white focus:ring-2 focus:ring-orange-200 dark:border-white/10 dark:bg-black/30 dark:text-white dark:placeholder:text-gray-500 dark:focus:bg-black/40 dark:focus:ring-orange-500/20"
                                />
                            </div>
                        </div>

                        <div className="b-period-end">
                            <div>
                                <label className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                                    {t("fields.endYear")}
                                </label>

                                <input
                                    aria-label={t("fields.endYear")}
                                    value={endYear}
                                    onChange={(event) =>
                                        setEndYear(event.target.value)
                                    }
                                    type="number"
                                    min="2000"
                                    max="9999"
                                    inputMode="numeric"
                                    placeholder={t("placeholders.optional")}
                                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-sm text-gray-800 outline-none transition placeholder:text-slate-400 focus:border-orange-400 focus:bg-white focus:ring-2 focus:ring-orange-200 dark:border-white/10 dark:bg-black/30 dark:text-white dark:placeholder:text-gray-500 dark:focus:bg-black/40 dark:focus:ring-orange-500/20"
                                />
                            </div>

                            <div>
                                <label className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                                    {t("fields.endMonth")}
                                </label>

                                <input
                                    aria-label={t("fields.endMonth")}
                                    value={endMonth}
                                    onChange={(event) =>
                                        setEndMonth(event.target.value)
                                    }
                                    type="number"
                                    min="1"
                                    max="12"
                                    inputMode="numeric"
                                    placeholder={t("placeholders.optional")}
                                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-sm text-gray-800 outline-none transition placeholder:text-slate-400 focus:border-orange-400 focus:bg-white focus:ring-2 focus:ring-orange-200 dark:border-white/10 dark:bg-black/30 dark:text-white dark:placeholder:text-gray-500 dark:focus:bg-black/40 dark:focus:ring-orange-500/20"
                                />
                            </div>
                        </div>

                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            {t("helps.endMonth")}
                        </p>

                        {isEndBeforeStart && (
                            <p className="text-xs font-semibold text-red-500 dark:text-red-400">
                                {t("validation.endBeforeStart")}
                            </p>
                        )}

                        <div>
                            <label className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                                {t("fields.memo")}
                            </label>

                            <textarea
                                aria-label={t("fields.memo")}
                                value={memo}
                                onChange={(event) => setMemo(event.target.value)}
                                placeholder={t("placeholders.memo")}
                                rows={3}
                                className="w-full resize-none rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-sm text-gray-800 outline-none transition placeholder:text-slate-400 focus:border-orange-400 focus:bg-white focus:ring-2 focus:ring-orange-200 dark:border-white/10 dark:bg-black/30 dark:text-white dark:placeholder:text-gray-500 dark:focus:bg-black/40 dark:focus:ring-orange-500/20"
                            />
                        </div>
                    </div>
                    <footer className="tc-dialog-actions">
                        <button
                            type="button"
                            onClick={onClose}
                            className="tc-btn"
                        >
                            {t("actions.cancel")}
                        </button>

                        <button
                            type="submit"
                            disabled={!canSubmit}
                            className="tc-btn tc-fill"
                        >
                            <Check size={16} aria-hidden />
                            {isSubmitting
                                ? isEditMode
                                    ? t("actions.updating")
                                    : t("actions.submitting")
                                : isEditMode
                                    ? t("actions.update")
                                    : t("actions.submit")}
                        </button>
                    </footer>
                </form>
            </div>
        </div>
    );
}
