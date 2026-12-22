import { useTranslations } from "next-intl";
import ReceiptReviewHeader from "./receipt-review/ReceiptReviewHeader";
import ReceiptWarnings from "./ReceiptWarnings";
import ReceiptReviewTable from "./receipt-review/ReceiptReviewTable";
import ReceiptReviewCompactList from "./receipt-review/ReceiptReviewCompactList";
import ReceiptReviewSelectionIssues from "./receipt-review/ReceiptReviewSelectionIssues";
import ReceiptReviewFooter from "./receipt-review/ReceiptReviewFooter";
import ReceiptReviewEditor from "./receipt-review/ReceiptReviewEditor";
import type { ReceiptReviewContentProps, ReceiptReviewListProps } from "./receipt-review/types";

type Props = ReceiptReviewListProps & ReceiptReviewContentProps;

/** 현재 검토 상태와 편집 컨트롤러를 받아 목록·오류와 상세 편집 창을 표시한다. 헤더·등록 버튼을 스크롤 본문 밖에 두고 카테고리 재시도는 전달받은 동작에 위임한다. */
export default function ReceiptReviewList({
    review,
    controller,
    categoryStatus,
    onRetryCategories,
    onClose,
    sourcePreviews,
}: Props) {
    const t = useTranslations("AccountBook.detail.transactionModal");
    // 결과가 불명확한 동안에는 원래 거래 내용만 재시도할 수 있도록 편집을 잠근다.
    const editableReview = review.unconfirmed ? { ...review, isBusy: true } : review;

    return (
        <section
            id="receipt-review-list"
            tabIndex={-1}
            className="flex min-h-0 min-w-0 flex-1 flex-col"
            aria-label={t("receipt.review.title")}
            data-testid="receipt-review-list"
        >
            <ReceiptReviewHeader
                review={editableReview}
                controller={controller}
            />
            <div
                className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain py-4 pr-1"
                data-testid="receipt-review-scroll-body"
            >
                {/* 경고도 목록과 함께 스크롤해 모바일에서 검토 영역을 고정으로 잠식하지 않는다. */}
                <ReceiptWarnings warnings={review.warnings} />
                {controller.viewMode === "TABLE" ? (
                    <ReceiptReviewTable
                        review={editableReview}
                        controller={controller}
                    />
                ) : (
                    <ReceiptReviewCompactList
                        review={editableReview}
                        controller={controller}
                    />
                )}
                <ReceiptReviewSelectionIssues
                    review={review}
                    controller={controller}
                />
                {review.error && !review.unconfirmed && (
                    <p
                        role="alert"
                        className="rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300"
                    >
                        {review.error}
                    </p>
                )}
            </div>
            <ReceiptReviewFooter
                review={review}
                controller={controller}
                onClose={onClose}
            />
            <ReceiptReviewEditor
                review={review}
                controller={controller}
                categoryStatus={categoryStatus}
                onRetryCategories={onRetryCategories}
                sourcePreviews={sourcePreviews}
            />
        </section>
    );
}
