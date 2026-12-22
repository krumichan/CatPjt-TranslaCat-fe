import { buildReceiptBatch, getOrCreateReceiptBatchAttempt } from "./batch";
import type { ReceiptReviewItem } from "./types";

/** 저장 전에 요청 자체가 거절된 경우에만 새 내용으로 교정할 수 있다. */
export class ReceiptRegistrationRejected extends Error {}

/** 등록 응답을 잃으면 원래 요청과 키를 함께 보관한다. 사진 목록의 변경과 독립된 단위다. */
export function prepareReceiptSubmission(items: ReceiptReviewItem[]) {
    const request = buildReceiptBatch(items);
    const { idempotencyKey } = getOrCreateReceiptBatchAttempt(null, request);
    const selected = items.filter((item) => item.selected);

    return {
        request,
        idempotencyKey,
        clientIds: new Set(selected.map((item) => item.clientId)),
        sourceIds: new Set(selected.map((item) => item.sourceImageId)),
    };
}
