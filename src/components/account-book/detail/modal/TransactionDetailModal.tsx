import { formatReceiptAmount, formatExchangeRate } from "@/utils/account-book/formatAmount";
import TransactionDetailRow from "../TransactionDetailRow";
import { createPortal } from "react-dom";
import { useRef } from "react";
import { useModalFocusTrap } from "@/hooks/useModalFocusTrap";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useAmountFormatter } from "@/components/account-book/AccountBookCurrencyProvider";
import type { AccountBookTransaction, CurrencyCode } from "@/types/accountBook";
import { parseReceiptPaymentBreakdown } from "@/utils/account-book/transactionDetail";

type Props = {
    transaction: AccountBookTransaction;
    currencyCode: CurrencyCode;
    onClose: () => void;
    portalTarget?: HTMLElement;
    onEdit?: (transaction: AccountBookTransaction) => void;
};

/** 저장된 거래와 영수증 환산 근거를 표시한다. 닫기와 선택적인 편집 동작은 호출자에게 전달한다.
 * 브라우저에서 마운트하며 지정된 컨테이너가 없으면 document.body에 모달을 렌더링한다.
 */
export default function TransactionDetailModal({
    transaction,
    currencyCode,
    onClose,
    portalTarget,
    onEdit
}: Props) {
    const dialogRef = useRef<HTMLElement>(null);
    useModalFocusTrap(true, dialogRef, onClose);

    // 포커스를 모달에 가둔 뒤 화면과 영수증 영역에 필요한 라벨 및 통화 포맷을 준비한다.
    const t = useTranslations("AccountBook.detail.transactionDetail");
    const receiptT = useTranslations("AccountBook.detail.transactionModal.receipt.review");
    const formatAmount = useAmountFormatter();

    // 옛 거래는 일부 영수증 필드만 저장했을 수 있어, 셋 중 어느 근거라도 있으면 상세를 보여 준다.
    const payments = parseReceiptPaymentBreakdown(transaction.receiptPaymentBreakdownJson);
    const isReceipt =
        transaction.originalAmount != null ||
        transaction.purchaseTotal != null ||
        transaction.receiptAnalysisRevision != null;
    return createPortal(
        <div className="tc-modal-root b-book-modal fixed inset-0 z-10000 overflow-y-auto px-2 py-3 sm:px-4 sm:py-12">
            <button
                type="button"
                aria-label={t("close")}
                onClick={onClose}
                className="tc-shade fixed inset-0 bg-black/50 backdrop-blur-sm"
            />
            <section
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-label={transaction.title || t("eyebrow")}
                aria-describedby="transaction-detail-title"
                className="tc-dialog b-book-panel b-transaction-view relative z-10 mx-auto max-h-[calc(100dvh-1.5rem)] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl sm:max-h-[calc(100dvh-6rem)] sm:p-6 dark:border-white/10 dark:bg-zinc-900"
            >
                <header className="flex items-start justify-between gap-3">
                    <h2 id="transaction-detail-title">{t("eyebrow")}</h2>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label={t("close")}
                        className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10"
                    >
                        <X size={20} />
                    </button>
                </header>
                <div className="b-transaction-data">
                    <dl className="grid gap-4">
                        <TransactionDetailRow
                            label={t("fields.type")}
                            value={t(`types.${transaction.type.toLowerCase()}`)}
                        />
                        <TransactionDetailRow
                            label={t("fields.title")}
                            value={transaction.title}
                        />
                        <TransactionDetailRow
                            label={t(transaction.type === "INCOME" ? "fields.incomeSource" : "fields.storeName")}
                            value={transaction.storeName}
                        />
                        <TransactionDetailRow
                            label={t("fields.category")}
                            value={transaction.category}
                        />
                        <TransactionDetailRow
                            label={t("fields.date")}
                            value={transaction.transactionDate}
                        />
                        <TransactionDetailRow
                            label={t("fields.amount")}
                            value={formatAmount(transaction.amount, currencyCode)}
                        />
                        <TransactionDetailRow
                            label={t("fields.memo")}
                            value={transaction.memo}
                        />
                    </dl>
                    {isReceipt && (
                        <section className="b-transaction-receipt">
                            <h3 className="font-bold text-slate-900 dark:text-white">
                                {t("receiptTitle")}
                            </h3>
                            <dl className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <TransactionDetailRow
                                    label={receiptT("purchaseTotal")}
                                    value={transaction.purchaseTotal == null ? null : formatReceiptAmount(transaction.purchaseTotal, transaction.originalCurrencyCode ?? "")}
                                />
                                <TransactionDetailRow
                                    label={receiptT("bookAmount")}
                                    value={
                                        transaction.bookAmount == null && transaction.originalAmount == null
                                            ? null
                                            : formatReceiptAmount(
                                                transaction.bookAmount ?? transaction.originalAmount,
                                                transaction.originalCurrencyCode ?? ""
                                            )
                                    }
                                />
                                <TransactionDetailRow
                                    label={receiptT("convertedAmount")}
                                    value={formatAmount(transaction.amount, transaction.targetCurrencyCode ?? currencyCode)}
                                />
                                <TransactionDetailRow
                                    label={receiptT("branchName")}
                                    value={transaction.receiptBranchName}
                                />
                                <TransactionDetailRow
                                    label={receiptT("transactionTime")}
                                    value={transaction.receiptTransactionTime}
                                />
                                <TransactionDetailRow
                                    label={receiptT("cashTendered")}
                                    value={transaction.cashTendered == null ? null : formatReceiptAmount(transaction.cashTendered, transaction.originalCurrencyCode ?? "")}
                                />
                                <TransactionDetailRow
                                    label={receiptT("change")}
                                    value={transaction.changeAmount == null ? null : formatReceiptAmount(transaction.changeAmount, transaction.originalCurrencyCode ?? "")}
                                />
                                <TransactionDetailRow
                                    label={t("fields.amountReason")}
                                    value={transaction.amountReason}
                                />
                            </dl>
                            {payments.length > 0 && (
                                <div className="mt-4">
                                    <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                                        {receiptT("paymentBreakdown")}
                                    </h4>
                                    <ul className="mt-2 space-y-1">
                                        {payments.map((payment, index) => (
                                            <li
                                                key={`${payment.paymentType}-${index}`}
                                                className="flex flex-wrap justify-between gap-2 text-sm"
                                            >
                                                <span>
                                                    {receiptT(`paymentTypes.${payment.paymentType}`)}
                                                    {payment.evidence ? ` · ${payment.evidence}` : ""}
                                                </span>
                                                <strong>{formatReceiptAmount(payment.amount, transaction.originalCurrencyCode ?? "")}</strong>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                            <dl className="mt-4 grid gap-4 border-t border-[var(--tc-ocean-border)] pt-4">
                                <TransactionDetailRow
                                    label={receiptT("exchangeRate")}
                                    value={transaction.exchangeRate == null ? null : formatExchangeRate(transaction.exchangeRate)}
                                />
                                <TransactionDetailRow
                                    label={receiptT("requestedDate")}
                                    value={transaction.requestedRateDate}
                                />
                                <TransactionDetailRow
                                    label={receiptT("effectiveDate")}
                                    value={transaction.effectiveRateDate}
                                />
                                <TransactionDetailRow
                                    label={receiptT("provider")}
                                    value={transaction.exchangeRateProvider}
                                />
                                <TransactionDetailRow
                                    label={receiptT("rateFetchedAt")}
                                    value={transaction.rateFetchedAt}
                                />
                                <TransactionDetailRow
                                    label={receiptT("convertedAt")}
                                    value={transaction.convertedAt}
                                />
                                <TransactionDetailRow
                                    label={t("fields.quoteId")}
                                    value={transaction.conversionQuoteId}
                                />
                                <TransactionDetailRow
                                    label={receiptT("roundingPolicy")}
                                    value={transaction.roundingMode && transaction.roundingPrecision != null ? `${transaction.roundingMode} / ${transaction.roundingPrecision} / ${transaction.conversionPolicyVersion ?? "—"}` : null}
                                />
                            </dl>
                        </section>
                    )}
                </div>
                <footer className="tc-dialog-actions">
                    <button
                        type="button"
                        onClick={onClose}
                        className="tc-btn"
                    >
                        {t("close")}
                    </button>
                    {onEdit && <button
                        type="button"
                        onClick={() => onEdit(transaction)}
                        className="tc-btn tc-fill"
                    >
                        {t("edit")}
                    </button>}
                </footer>
            </section>
        </div>,
        portalTarget ?? document.body
    );
}
