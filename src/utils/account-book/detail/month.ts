export type YearMonth = {
    year: number;
    month: number;
};

/** 브라우저 로컬 달력의 현재 연월을 YYYY-MM 선택값으로 반환한다. */
export function getCurrentMonthValue() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");

    return `${year}-${month}`;
}

/** 필터 선택값에서 연도·월 숫자를 읽는다. 전체 기간이거나 숫자로 해석할 수 없으면 null을 반환한다. */
export function parseSelectedMonthValue(selectedMonth: string): YearMonth | null {
    if (selectedMonth === "ALL") {
        return null;
    }

    // 전체 기간 표식을 먼저 처리한 뒤 `연도-월` 문자열의 두 부분을 읽는다.
    const [year, month] = selectedMonth.split("-").map(Number);

    if (!Number.isFinite(year) || !Number.isFinite(month)) {
        return null;
    }

    return {
        year,
        month,
    };
}
