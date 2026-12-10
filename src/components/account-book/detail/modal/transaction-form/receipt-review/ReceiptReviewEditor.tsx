import { useTranslations } from "next-intl";
import ReceiptReviewModal from "../ReceiptReviewModal";
import ReceiptReviewCard from "../ReceiptReviewCard";
import type { ReceiptReviewContentProps, ReceiptReviewListProps } from "./types";

type Props = ReceiptReviewContentProps & Pick<
    ReceiptReviewListProps, "categoryStatus" | "onRetryCategories" | "sourcePreviews"
>;

/** 開いている候補の一時編集を描画する。候補の版がずれた場合は警告を表示し、適用を止める。 */
export default function ReceiptReviewEditor({
    review,
    controller,
    categoryStatus,
    onRetryCategories,
    sourcePreviews,
}: Props) {
    const t = useTranslations("AccountBook.detail.transactionModal");
    const {
        activeDraft,
        conflicted,
        modalConflict,
        categoryOptions,
        returnFocusRef
    } = controller;

    // 一時編集が存在する場合に限って元画像と現在の一覧位置を照合する。
    if (!activeDraft)
        return null;
    const index = review.items.findIndex((item) => item.clientId === activeDraft.item.clientId);
    const source = sourcePreviews.find((item) => item.sourceImageId === activeDraft.item.sourceImageId);

    return (
        <ReceiptReviewModal
            title={t("receipt.review.editTitle", { index: index + 1 })}
            returnFocusRef={returnFocusRef}
            onClose={controller.closeEditor}
        >
            {(conflicted || modalConflict) && (
                <p
                    role="alert"
                    className="mb-3 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700 dark:bg-red-500/10 dark:text-red-300"
                >
                    {t("receipt.review.revisionConflict")}
                </p>
            )}
            {review.error && <p role="alert" className="mb-3 rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">{review.error}</p>}
            <ReceiptReviewCard
                item={activeDraft.item}
                index={index}
                categoryOptions={categoryOptions}
                categoryStatus={categoryStatus}
                disabled={review.isBusy}
                sourcePreviewUrl={source?.previewUrl}
                previewing={review.previewingId === activeDraft.item.clientId}
                validation={review.validate(activeDraft.item)}
                onChange={controller.changeDraft}
                onPreview={controller.previewDraft}
                onApply={controller.applyDraft}
                onCancel={controller.closeEditor}
                onRetryCategories={onRetryCategories}
                applyDisabled={conflicted || modalConflict}
            />
        </ReceiptReviewModal>
    );
}
