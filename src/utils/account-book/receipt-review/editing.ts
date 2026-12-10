import type { ReceiptPaymentType } from "@/types/accountBook";
import type { ReceiptReviewItem, ReceiptEditableField } from "./types";
import { recalculateAmountFacts } from "./money";
import { staleConversion } from "./conversion";
import { applyReceiptInlineAmountCorrection } from "./inlineAmount";

/** 현재 초안의 리비전을 확인 완료로 기록한다. 등록 전 필수 항목은 별도의 검증에서 확인한다. */
export function completeReceiptReview(item: ReceiptReviewItem): ReceiptReviewItem {
    return { ...item, reviewedRevision: item.draftRevision };
}

/**
 * 지점명을 의도적으로 생략하도록 기록하고, 변경된 초안은 사용자가 다시 확인하게 한다.
 */
export function omitReceiptBranch(item: ReceiptReviewItem): ReceiptReviewItem {
    return {
        ...item,
        branchName: null,
        branchOmittedByUser: true,
        reviewedRevision: null,
    };
}

/**
 * 지정한 항목을 화면 초안에 반영해 반환한다. 같은 값은 기존 객체를 반환하며 복합 결제의 반영액은 상세 결제에서 수정한다.
 * 환율에 영향을 주는 필드가 변경되면 견적을 무효화하고 다시 확인할 상태로 바꾼다.
 */
export function editReceiptReview(item: ReceiptReviewItem, field: ReceiptEditableField, value: string): ReceiptReviewItem {
    const nextValue = field === "originalCurrencyCode" ? value.toUpperCase() : value;
    if ((item[field] ?? "") === nextValue)
        return item;

    // 단순 금액 정정은 입력 위치와 관계없이 구매총액·단일 결제 사실을 함께 갱신한다.
    if (field === "originalAmount" || field === "purchaseTotal") {
        const corrected = applyReceiptInlineAmountCorrection(item, nextValue);
        if (corrected) {
            // 소수점 입력 중간값(예: 15.)을 지우지 않는다. 등록 검증은 유효한 Decimal만 허용한다.
            return field === "originalAmount" ? { ...corrected, originalAmount: nextValue } : corrected;
        }
        // 포인트/복수 결제의 반영액은 상세 사실에서만 계산한다.
        if (field === "originalAmount")
            return item;
    }

    // 일반 편집은 먼저 초안을 만들고, 금액 근거가 변경된 경우에만 반영액을 다시 계산한다.
    const amountFactChanged = ["purchaseTotal", "cashTendered", "change"].includes(field);
    const sourceChanged = amountFactChanged
        || ["originalCurrencyCode", "transactionDate"].includes(field);
    let next = { ...item, [field]: nextValue } as ReceiptReviewItem;
    if (field === "categoryName")
        next = {
            ...next,
            categorySelection: nextValue,
            directCategoryName: "",
            categorySource: "USER",
            categoryReason: "USER_EDITED",
        };
    if (amountFactChanged) {
        next = recalculateAmountFacts(next);
        if (next.amountCorrection)
            next = { ...next, amountCorrection: { ...next.amountCorrection, correctedAmount: next.originalAmount } };
    }

    // 계산 결과를 확정한 뒤 사용자 확인을 다시 요청하고 금융 입력이 바뀐 경우 이전 환율을 폐기한다.
    next = { ...next, reviewedRevision: null };
    return sourceChanged ? {
        ...next,
        conversionStale: true,
        conversion: staleConversion(next)
    } : next;
}

/**
 * 지정한 결제 항목의 금액과 선택적 결제 유형을 수정한다. 항목이 없으면 기존 초안을 반환한다.
 * 상세 근거로 장부 반영액을 다시 계산하고 기존 환율과 사용자 확인을 무효화한다.
 */
export function editReceiptPayment(
    item: ReceiptReviewItem,
    index: number,
    amount: string,
    paymentType?: ReceiptPaymentType
): ReceiptReviewItem {
    const current = item.paymentBreakdown[index];
    if (!current)
        return item;

    // 사용자가 정정한 결제 유형과 AI 관측 유형을 구분한다. 원문 근거/중복 그룹은 보존한다.
    const observedPaymentTypes = paymentType && paymentType !== current.paymentType
        ? { ...item.observedPaymentTypes, [index]: item.observedPaymentTypes?.[index] ?? current.paymentType }
        : item.observedPaymentTypes;
    const payments = item.paymentBreakdown.map((payment, paymentIndex) => paymentIndex === index
        ? { ...payment, amount, paymentType: paymentType ?? payment.paymentType } : payment);
    const next = recalculateAmountFacts({ ...item, paymentBreakdown: payments, observedPaymentTypes });

    return {
        ...next,
        amountCorrection: next.amountCorrection ? { ...next.amountCorrection, correctedAmount: next.originalAmount } : null,
        conversionStale: true,
        conversion: staleConversion(next),
        reviewedRevision: null
    };
}
