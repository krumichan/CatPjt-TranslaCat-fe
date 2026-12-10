import type { ReceiptBlockingField } from "./receiptReview";
import type { ReceiptRowState } from "@/types/accountBookReceiptReview";

/** 검토 행의 편집용 ID와 입력 칸을 조합해 포커스를 보낼 DOM 식별자를 반환한다. */
export function receiptFieldId(clientId: string, field: ReceiptBlockingField): string {
    return `receipt-${clientId}-${field}`;
}

/** 검토 행의 처리 단계에 맞춰 밝은 테마와 어두운 테마의 배경 클래스를 반환한다. */
export function receiptRowClassName(state: ReceiptRowState): string {
    switch (state) {
        case "PENDING":
            return "bg-amber-500/[0.08] dark:bg-amber-300/[0.09]";
        case "READY":
            return "bg-emerald-500/[0.07] dark:bg-emerald-300/[0.08]";
        default:
            return "bg-red-500/[0.07] dark:bg-red-400/[0.09]";
    }
}
