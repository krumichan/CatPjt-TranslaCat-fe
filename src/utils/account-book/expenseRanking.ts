import type { AccountBookRankingChartItem } from "@/types/accountBook";
import { decimalToUnits, sumDecimalAmounts } from "./decimalMoney";

// 저장 단위로 환산한 소계의 비율을 소수 둘째 자리로 표시한다. 총액이 0 이하면 0으로 반환한다.
function calculatePercentage(amount: number | string, totalAmount: number | string) {
    const totalUnits = decimalToUnits(totalAmount);
    if (totalUnits <= BigInt(0)) {
        return 0;
    }

    // 부동소수점으로 바꾸기 전에 정수 단계에서 반올림해 저장된 금액의 자리수를 활용한다.
    return Number((decimalToUnits(amount) * BigInt(10000) + totalUnits / BigInt(2)) / totalUnits) / 100;
}

/** 입력 순서를 유지해 차트 항목을 만든다. 제한을 넘으면 뒤쪽 항목의 금액과 건수를 합쳐 지정한 이름의 항목으로 반환한다. */
export function buildPieChartItems(
    items: AccountBookRankingChartItem[],
    totalAmount: number | string,
    maxItems: number,
    othersName: string
): AccountBookRankingChartItem[] {
    if (items.length <= maxItems) {
        return items;
    }

    const visibleCount = Math.max(maxItems - 1, 1);
    const visibleItems = items.slice(0, visibleCount);
    const othersItems = items.slice(visibleCount);

    // 화면에 보일 항목을 먼저 나눈 뒤 나머지를 같은 저장 정밀도로 더하고 건수도 합산한다.
    const othersAmount = sumDecimalAmounts(othersItems.map((item) => item.amount));

    const othersTransactionCount = othersItems.reduce(
        (total, item) => total + item.transactionCount,
        0
    );

    return [
        ...visibleItems,
        {
            name: othersName,
            amount: othersAmount,
            transactionCount: othersTransactionCount,
            percentage: calculatePercentage(othersAmount, totalAmount),
        },
    ];
}

export type ExpenseRankingSelection = AccountBookRankingChartItem & {
    groupKeys: (string | null)[];
    excludedGroupKeys?: (string | null)[];
};

/** 차트 표시 행과 상세 조회에 쓰는 그룹 키를 함께 반환한다. 합산 행에는 원본 키와 제외 조건을 모두 보존한다. */
export function buildPieChartSelections(
    items: AccountBookRankingChartItem[],
    totalAmount: number | string,
    maxItems: number,
    othersName: string
): ExpenseRankingSelection[] {
    const visibleCount = Math.max(maxItems - 1, 1);

    // 표시명 대신 원래 집계 키를 보존해 실제 '기타'와 합산 항목을 구분한다.
    return buildPieChartItems(items, totalAmount, maxItems, othersName).map((item, index) => {
        const isCombined = items.length > maxItems && index === visibleCount;
        const members = isCombined
            ? items.slice(visibleCount)
            : [items[index]];

        // 서버 키를 우선하고 키가 없는 이전 응답만 표시명으로 식별한다. null은 명시한 그룹 키로 보존한다.
        const groupKey = (member: AccountBookRankingChartItem) =>
            member.groupKey === undefined ? member.name : member.groupKey;

        return {
            ...item,
            groupKeys: members.map(groupKey),
            // 기타는 보이는 소수의 그룹을 제외해 매장이 많아도 요청이 커지지 않게 한다.
            ...(isCombined ? { excludedGroupKeys: items.slice(0, visibleCount).map(groupKey) } : {}),
        };
    });
}
