import type { ReceiptPaymentItem } from "@/types/accountBook";

const PAYMENT_TYPES = new Set([
    "LOYALTY_POINTS", "CASH", "CREDIT_CARD", "DEBIT_CARD", "ELECTRONIC_MONEY",
    "GIFT_CARD", "VOUCHER", "OTHER_PAID", "UNKNOWN",
]);

/** 저장된 영수증 결제 내역을 행 단위로 읽는다. 없는 값이나 깨진 JSON은 빈 목록이며 유효하지 않은 행은 제외한다. */
export function parseReceiptPaymentBreakdown(value?: string | null): ReceiptPaymentItem[] {
    if (!value) return [];
    try {
        const parsed: unknown = JSON.parse(value);
        if (!Array.isArray(parsed)) return [];

        // 배열을 확인한 뒤 각 행의 결제 유형과 금액을 독립적으로 검증해 손상된 행 하나가 전체 표시를 지우지 않게 한다.
        return parsed.flatMap((item): ReceiptPaymentItem[] => {
            if (!item || typeof item !== "object") return [];
            const row = item as Record<string, unknown>;
            if (
                typeof row.paymentType !== "string"
                || !PAYMENT_TYPES.has(row.paymentType)
                || typeof row.amount !== "string"
            ) return [];
            return [{
                paymentType: row.paymentType as ReceiptPaymentItem["paymentType"],
                amount: row.amount,
                evidence: typeof row.evidence === "string" ? row.evidence : null,
                duplicateGroup: typeof row.duplicateGroup === "string" ? row.duplicateGroup : null,
            }];
        });
    } catch {
        return [];
    }
}
