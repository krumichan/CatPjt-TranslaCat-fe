import { useTranslations } from "next-intl";
import { RECEIPT_BATCH_LIMIT } from "@/utils/account-book/receipt-review/batch";
import type { ReceiptReviewContentProps } from "./types";

type Props = ReceiptReviewContentProps & {
    onClose: () => void;
};

/** 선택 요약과 등록 버튼을 표시한다. 처리 중이거나 아직 적용하지 않은 행·모달 편집이 있으면 등록할 수 없다. */
export default function ReceiptReviewFooter({ review, controller, onClose }: Props) {
    const t = useTranslations("AccountBook.detail.transactionModal");
    const { hasTitleEdit, hasInlineEdit } = controller;

    return (
        <footer className="shrink-0 space-y-1 border-t border-slate-200 bg-white/95 pb-[max(0.25rem,env(safe-area-inset-bottom))] pt-2 sm:space-y-2 sm:pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:pt-3 dark:border-white/10 dark:bg-zinc-900/95">
            <p
                className="text-xs text-slate-600 dark:text-slate-300"
                aria-live="polite"
            >
                {t("receipt.review.selectionSummary", review.selectionSummary)}
            </p>
            {(review.unconfirmed || review.exceedsLimit) && (
                <p role="alert" className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                    {review.unconfirmed
                        ? review.error
                        : t("receipt.review.selectionLimit", { limit: RECEIPT_BATCH_LIMIT })}
                </p>
            )}
            {hasInlineEdit && (
                <p
                    role="status"
                    className="text-xs font-semibold text-amber-700 dark:text-amber-300"
                >
                    {t(hasTitleEdit ? "receipt.review.inlineTitlePending" : "receipt.review.inlineAmountPending")}
                </p>
            )}
            {/* 작은 화면에서는 상단 닫기 버튼을 유지하고 등록 동작만 하단에 둔다. */}
            <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
                <button
                    type="button"
                    onClick={onClose}
                    disabled={review.isBusy}
                    className="hidden rounded-xl border border-slate-300 px-4 py-3 text-sm font-semibold text-slate-600 sm:inline-flex disabled:opacity-50 dark:text-slate-300"
                >
                    {t("actions.cancel")}
                </button>
                <button
                    type="button"
                    data-testid="receipt-submit-selected"
                    onClick={() => void review.submit()}
                    disabled={
                        !review.canSubmit ||
                        review.isBusy ||
                        hasInlineEdit ||
                        Boolean(controller.activeDraft)
                    }
                    className="rounded-xl bg-orange-500 px-4 py-2 text-sm font-semibold text-white sm:py-3 disabled:cursor-not-allowed disabled:bg-slate-300 dark:disabled:bg-slate-700"
                >
                    {review.isSubmitting ? t("actions.submitting")
                        : review.unconfirmed ? t("receipt.review.retryOriginal")
                        : t("receipt.review.register", { count: review.selectedCount })}
                </button>
            </div>
        </footer>
    );
}
