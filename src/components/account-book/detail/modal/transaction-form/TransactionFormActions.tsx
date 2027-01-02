import { useTranslations } from "next-intl";

type TransactionFormActionsProps = {
    canSubmit: boolean;
    isSubmitting: boolean;
    isAnalyzingReceipt: boolean;
    submitLabel: string;
    onClose: () => void;
};

/** 送信状態をボタンに反映する。送信はフォームの onSubmit に任せ、取消は呼び出し元に伝える。 */
export default function TransactionFormActions({
    canSubmit,
    isSubmitting,
    isAnalyzingReceipt,
    submitLabel,
    onClose,
}: TransactionFormActionsProps) {
    const t = useTranslations("AccountBook.detail.transactionModal");

    return (
        <div className="tc-dialog-actions b-pinned">
            <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="tc-btn"
            >
                {t("actions.cancel")}
            </button>

            <button
                type="submit"
                disabled={!canSubmit || isSubmitting || isAnalyzingReceipt}
                className="tc-btn tc-fill"
            >
                {isSubmitting ? t("actions.submitting") : submitLabel}
            </button>
        </div>
    );
}
