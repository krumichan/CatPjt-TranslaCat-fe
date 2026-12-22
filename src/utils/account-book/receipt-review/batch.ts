import type { ReceiptReviewItem, ReceiptBatchAttempt } from "./types";
import type { ReceiptRegistrationCandidate, ReceiptBatchRegistrationRequest } from "@/types/accountBook";
import { canRegisterReceipt } from "./validation";

/** 한 사진에서 여러 거래 후보가 나올 수 있으므로 사진 수와 별개로 제한한다. */
export const RECEIPT_BATCH_LIMIT = 30;

/**
 * 검토 화면의 한 영수증을 등록 요청에 넣을 후보로 변환한다.
 * 문자열을 정규화하고, 보조 검토 모드는 원본 영역과 확인 리비전도 보낸다. 등록 가능 여부는 호출자가 검증한다.
 */
export function toReceiptCandidate(item: ReceiptReviewItem): ReceiptRegistrationCandidate {
    const candidate: ReceiptRegistrationCandidate = {
        receiptId: item.registrationReceiptId,
        title: item.title.trim(),
        storeName: item.storeName?.trim() || null,
        branchName: item.branchName?.trim() || null,
        categoryName: item.categoryName.trim(),
        categorySource: item.categorySource,
        categoryReason: item.categoryReason?.trim() || null,
        purchaseTotal: item.purchaseTotal.trim(),
        paymentBreakdown: item.paymentBreakdown.map((payment) => ({ ...payment, amount: payment.amount.trim() })),
        cashTendered: item.cashTendered?.trim() || null,
        change: item.change?.trim() || null,
        originalAmount: item.originalAmount.trim(),
        originalCurrencyCode: item.originalCurrencyCode.trim().toUpperCase(),
        transactionDate: item.transactionDate,
        transactionTime: item.transactionTime?.trim() || null,
        memo: item.memo?.trim() || null,
        conversionQuoteId: item.conversion.conversionQuoteId,
        // The provider trace is the durable source link stored by BE. Queue ids remain
        // local UI identities and continue to drive retry/removal/revision handling.
        sourceImageId: item.analysisTraceId ?? item.sourceImageId,
        analysisRevision: item.analysisRevision,
        amountPolicyVersion: item.amountPolicyVersion,
        amountReason: item.amountReason,
        reviewStatus: item.reviewStatus,
    };

    // 보조 검토에서만 확인 리비전과 사용자가 고른 영역을 보내 기존 자동 등록의 본문 형식을 유지한다.
    if (item.reviewMode === "ASSISTED")
        Object.assign(
            candidate,
            {
                reviewMode: item.reviewMode,
                draftRevision: item.draftRevision,
                reviewedRevision: item.reviewedRevision,
                sourceRegion: item.sourceRegion,
                branchOmittedByUser: item.branchOmittedByUser,
            }
        );
    return candidate;
}

/**
 * 선택한 영수증을 현재 순서 그대로 한 등록 요청으로 만든다.
 * 선택이 없거나 하나라도 검토 또는 환율 조건을 충족하지 않으면 오류를 던진다.
 */
export function buildReceiptBatch(items: ReceiptReviewItem[]): ReceiptBatchRegistrationRequest {
    // 선택한 전체를 먼저 검증해 일부 영수증만 담긴 요청이 생성되지 않게 한다.
    const selected = items.filter((item) => item.selected);
    if (selected.length > RECEIPT_BATCH_LIMIT)
        throw new RangeError("Receipt batch exceeds the transaction limit.");
    if (!selected.length || selected.some((item) => !canRegisterReceipt(item)))
        throw new Error("Selected receipts require review and a current conversion preview.");

    return { receipts: selected.map(toReceiptCandidate) };
}

/**
 * 같은 등록 후보를 재요청할 때 기존 멱등 키를 재사용한다.
 * 후보의 내용이나 순서가 달라져 직렬화 서명이 바뀌면 전달된 키 생성기를 호출한다.
 */
export function getOrCreateReceiptBatchAttempt(
    previous: ReceiptBatchAttempt | null,
    request: ReceiptBatchRegistrationRequest,
    createKey: () => string = () => `receipt-${crypto.randomUUID()}`
): ReceiptBatchAttempt {
    // 실제 요청할 후보 배열을 기준으로 직렬화해 같은 UI 선택이라도 편집 이후에는 별도 시도로 처리한다.
    const signature = JSON.stringify(request.receipts);
    return previous?.signature === signature ? previous : { signature, idempotencyKey: createKey() };
}
