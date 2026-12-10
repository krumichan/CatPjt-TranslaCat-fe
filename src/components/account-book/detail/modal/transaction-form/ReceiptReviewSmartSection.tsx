"use client";

import { useReceiptReviewListController } from "@/hooks/account-book/detail/receipt/useReceiptReviewListController";
import ReceiptReviewList from "./ReceiptReviewList";
import type { ReceiptReviewListProps } from "./receipt-review/types";

/** 現在の領収書候補とカテゴリから確認一覧の操作状態を組み立てて一覧に渡す。 */
export default function ReceiptReviewSmartSection(props: ReceiptReviewListProps) {
    const controller = useReceiptReviewListController({
        review: props.review,
        categoryNames: props.categoryNames,
    });

    return (
        <ReceiptReviewList
            {...props}
            controller={controller}
        />
    );
}
