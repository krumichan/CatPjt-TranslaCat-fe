
/** 지출 목표 폼의 연도와 월을 초기화한다. 전체 기간 화면이면 전달한 로컬 날짜를 사용한다. */
export function getDefaultYearMonth(selectedMonth: string, now: Date = new Date()) {
    if (selectedMonth === "ALL") {
        return {
            year: String(now.getFullYear()),
            month: String(now.getMonth() + 1).padStart(2, "0"),
        };
    }

    const [year, month] = selectedMonth.split("-");

    return {
        year,
        month,
    };
}
