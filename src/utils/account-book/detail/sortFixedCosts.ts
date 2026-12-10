import { AccountBookFixedCost } from "@/types/accountBook";

/** 원본 배열을 보존하고 활성 여부, 결제일 오름차순, ID 내림차순으로 고정비 목록을 정렬한다. */
export function sortFixedCosts(fixedCosts: AccountBookFixedCost[]) {
    // 활성 상태를 먼저 비교해 비활성 항목을 아래로 보내고, 같은 상태에서만 결제일과 동률을 판단한다.
    return [...fixedCosts].sort((a, b) => {
        if (a.active !== b.active) {
            return a.active ? -1 : 1;
        }

        if (a.paymentDay !== b.paymentDay) {
            return a.paymentDay - b.paymentDay;
        }

        return b.id - a.id;
    });
}
