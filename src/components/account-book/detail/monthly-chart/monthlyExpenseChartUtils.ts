import type { AccountBookMonthlyChartItem } from "@/types/accountBook";
import { decimalToUnits } from "@/utils/account-book/decimalMoney";

export type MonthlyExpenseChartRow = AccountBookMonthlyChartItem & {
    monthLabel: string;
};

export function getBudgetDiff(row: MonthlyExpenseChartRow) {
    if (row.expenseGoalAmount == null) {
        return null;
    }

    return decimalToUnits(row.expenseAmount) - decimalToUnits(row.expenseGoalAmount);
}

/** 시간순 월별 행에서 최근 상태 카드에 표시할 행을 선택한다. 올해 데이터는 현재 월까지 우선하고 빈 배열이면 null이다. */
export function getLatestBudgetStatusItem(data: MonthlyExpenseChartRow[]) {
    if (data.length === 0) {
        return null;
    }

    const today = new Date();
    const currentYear = today.getFullYear();
    const currentMonth = today.getMonth() + 1;
    const chartYear = data[0]?.year;

    // 올해 차트에서만 아직 지나지 않은 월을 제외한다. 과거·미래 연도 화면은 제공된 범위를 그대로 쓴다.
    const targetData = data.filter((item) => {
        if (chartYear < currentYear) {
            return true;
        }

        if (chartYear > currentYear) {
            return true;
        }

        return item.month <= currentMonth;
    });

    const candidates = targetData.length > 0 ? targetData : data;


    // 먼저 실제 지출·수입·목표가 있는 가장 최근 행을 찾아 해당 기간의 의미 있는 요약을 표시한다.
    return (
        [...candidates]
            .reverse()
            .find(
                (item) =>
                    decimalToUnits(item.expenseAmount) > BigInt(0) ||
                    decimalToUnits(item.incomeAmount) > BigInt(0) ||
                    item.expenseGoalAmount != null
            ) ?? candidates[candidates.length - 1] ?? null
    );
}

export function hasMonthlyChartData(data: MonthlyExpenseChartRow[]) {
    return data.some(
        (item) =>
            decimalToUnits(item.incomeAmount) > BigInt(0) ||
            decimalToUnits(item.expenseAmount) > BigInt(0) ||
            decimalToUnits(item.balance) !== BigInt(0) ||
            item.expenseGoalAmount != null
    );
}
