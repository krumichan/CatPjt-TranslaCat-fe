import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import {
    AccountBookFixedCost,
    CurrencyCode,
} from "@/types/accountBook";
import { useAmountFormatter } from "@/components/account-book/AccountBookCurrencyProvider";
import DetailRow from "@/components/account-book/detail/fixed-cost/DetailRow";
import { formatYearMonth } from "@/components/account-book/detail/fixed-cost/formatYearMonth";

type FixedCostDetailModalProps = {
    fixedCost: AccountBookFixedCost | null;
    currencyCode: CurrencyCode;
    onClose: () => void;
};

/** 고정비의 전체 이름과 금액을 원래 정밀도로 보여 주는 읽기 전용 창이다. */
export default function FixedCostDetailModal({
    fixedCost,
    currencyCode,
    onClose,
}: FixedCostDetailModalProps) {
    const formatAmount = useAmountFormatter();
    const t = useTranslations("AccountBook.detail.fixedCost");

    if (!fixedCost || typeof document === "undefined") {
        return null;
    }

    const startMonth = formatYearMonth(
        fixedCost.startYear,
        fixedCost.startMonth
    );

    const endMonth =
        fixedCost.endYear && fixedCost.endMonth
            ? formatYearMonth(fixedCost.endYear, fixedCost.endMonth)
            : t("ongoing");

    return createPortal(
        <div className="tc-modal-root b-book-modal fixed inset-0 z-9999 overflow-y-auto overscroll-contain px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-4 sm:py-10">
            <button
                type="button"
                aria-label={t("detail.actions.close")}
                onClick={onClose}
                className="tc-shade fixed inset-0 bg-black/50 backdrop-blur-sm"
            />

            <div role="dialog" aria-modal="true" aria-label={fixedCost.title}
                className="tc-dialog b-book-panel b-ledger-sheet">
                <header>
                    <h2>{t("actions.detail")}</h2>
                    <button type="button" onClick={onClose} aria-label={t("detail.actions.close")}>
                        <X size={20} aria-hidden />
                    </button>
                </header>
                <div className="b-ledger-fields b-recurring-data">
                    <DetailRow label={t("modal.fields.title")} value={fixedCost.title} />
                    <DetailRow
                        label={t("detail.fields.amount")}
                        value={`-${formatAmount(fixedCost.amount, currencyCode)}`}
                        valueClassName="text-red-500 dark:text-red-400"
                    />

                    <DetailRow
                        label={t("detail.fields.category")}
                        value={fixedCost.category}
                    />

                    <DetailRow
                        label={t("detail.fields.storeName")}
                        value={fixedCost.storeName || t("detail.empty.storeName")}
                    />

                    <DetailRow
                        label={t("detail.fields.paymentDay")}
                        value={t("paymentDay", { day: fixedCost.paymentDay })}
                    />

                    <DetailRow
                        label={t("detail.fields.period")}
                        value={t("period", {
                            start: startMonth,
                            end: endMonth,
                        })}
                    />

                    <DetailRow
                        label={t("detail.fields.status")}
                        value={
                            fixedCost.active
                                ? t("status.active")
                                : t("status.inactive")
                        }
                    />

                    <DetailRow label={t("detail.fields.memo")} value={fixedCost.memo || t("detail.empty.memo")} />
                </div>
                <footer className="tc-dialog-actions">
                    <button
                        type="button"
                        onClick={onClose}
                        className="tc-btn tc-fill"
                    >
                        {t("detail.actions.closeButton")}
                    </button>
                </footer>
            </div>
        </div>,
        document.body
    );
}
