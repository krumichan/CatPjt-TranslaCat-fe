import { useTranslations } from "next-intl";
import {
    editReceiptReview,
    classifyReceiptInlineAmountEdit,
    type ReceiptEditableField,
    type ReceiptRegistrationValidation,
    type ReceiptReviewItem,
} from "@/utils/account-book/receiptReview";
import { receiptFieldId } from "@/utils/account-book/receiptReviewPresentation";
import TransactionField from "../TransactionField";
import { inputClassName } from "../constants";

type Props = {
    item: ReceiptReviewItem;
    field: ReceiptEditableField;
    label: string;
    options?: {
        type?: string;
        inputMode?: "decimal";
        maxLength?: number;
    };
    validation: ReceiptRegistrationValidation;
    onChange: (item: ReceiptReviewItem) => void;
};

/** 対象の項目と検証結果を表示し、編集後の候補を返す。
 * 支払内訳から決まる原金額は読み取り専用にし、修正に必要な明細へフォーカスを移す操作を提供する。
 */
export default function ReceiptReviewField({ item, field, label, options = {}, validation, onChange }: Props) {
    const t = useTranslations("AccountBook.detail.transactionModal");
    const id = receiptFieldId(item.clientId, field);
    const issue = validation.blockingIssues.find((entry) => entry.field === field);
    const error = issue ? t(`receipt.review.blockingIssues.${issue.code}`) : null;

    // 原金額だけに内訳の制約を適用し、入力を描画する前に直接編集できるかを判定する。
    const amountPolicy = field === "originalAmount" ? classifyReceiptInlineAmountEdit(item) : null;
    const derivedAmount = amountPolicy?.mode === "DETAILS_REQUIRED";
    const amountHint = amountPolicy ? t(derivedAmount
        ? "receipt.review.derivedAmountHint"
        : amountPolicy.mode === "SINGLE_PAYMENT" ? "receipt.review.inlineAmountSinglePaymentScope" : "receipt.review.inlineAmountSimpleScope") : null;
    const required = !["memo", "storeName", "branchName", "cashTendered", "change", "transactionTime"].includes(field);

    return (
        <TransactionField
            id={id}
            label={label}
            required={required}
            error={error}
            hint={amountHint}
        >
            <input
                id={id}
                {...options}
                value={item[field] ?? ""}
                readOnly={derivedAmount}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? `${id}-error` : amountHint ? `${id}-hint` : undefined}
                onChange={(event) => onChange(editReceiptReview(
                    item,
                    field,
                    event.target.value
                ))}
                className={inputClassName}
            />
            {derivedAmount && (
                <button type="button" className="mt-1 text-xs font-semibold text-orange-700 underline dark:text-orange-300"
                    onClick={(event) => {
                        const details = event.currentTarget.closest("article")?.querySelector("details");
                        // 折りたたまれた入力にフォーカスできるよう、先に明細を開く。
                        if (details) details.open = true;
                        const target = item.paymentBreakdown.length ? "paymentBreakdown" : "cashTendered";
                        document.getElementById(receiptFieldId(item.clientId, target))?.focus();
                    }}>
                    {t("receipt.review.receiptDetails")}
                </button>
            )}
        </TransactionField>
    );
}
