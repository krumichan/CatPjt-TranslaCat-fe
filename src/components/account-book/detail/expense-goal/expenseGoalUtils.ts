import { decimalToUnits, unitsToDecimal } from "@/utils/account-book/decimalMoney";

/** 목표와 지출 값을 고정 정밀도로 비교해 목표 설정 여부, 실제 사용률, 표시 막대 비율과 잔여·초과 금액을 계산한다. */
export function calculateExpenseGoalStatus(
    goalAmount: number | string | null,
    expenseAmount: number | string
) {
    const goalUnits = decimalToUnits(goalAmount ?? 0);
    const expenseUnits = decimalToUnits(expenseAmount);
    const normalizedGoalAmount = unitsToDecimal(goalUnits);
    const hasGoal = goalUnits > BigInt(0);

    // 저장 정밀도로 변환한 뒤 목표가 양수일 때만 나눗셈으로 실제 사용률을 구한다.
    const usageRate = hasGoal
        ? Number((expenseUnits * BigInt(100) + goalUnits / BigInt(2)) / goalUnits)
        : 0;

    // 막대용 비율만 100에서 제한한다. 실제 비율과 양방향 차액은 초과 표시와 설명에 그대로 제공한다.
    const progressRate = Math.min(usageRate, 100);
    const difference = goalUnits - expenseUnits;
    const remainingAmount = unitsToDecimal(difference > BigInt(0) ? difference : BigInt(0));
    const exceededAmount = unitsToDecimal(difference < BigInt(0) ? -difference : BigInt(0));
    const isExceeded = hasGoal && expenseUnits > goalUnits;

    return {
        normalizedGoalAmount,
        hasGoal,
        usageRate,
        progressRate,
        remainingAmount,
        exceededAmount,
        isExceeded,
    };
}
