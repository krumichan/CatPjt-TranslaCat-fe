import type {
    AccountBookCategory,
    AccountBookFixedCost,
    AccountBookStoreSuggestion,
} from "@/types/accountBook";

export const DIRECT_INPUT_VALUE = "__DIRECT_INPUT__";

export const STORE_NONE_VALUE = "__NONE__";

function getCurrentYearMonth(now: Date = new Date()) {

    return {
        year: String(now.getFullYear()),
        month: String(now.getMonth() + 1),
    };
}

export function isValidYearMonth(year: string, month: string) {
    return (
        Number(year) >= 2000 &&
        Number(year) <= 9999 &&
        Number(month) >= 1 &&
        Number(month) <= 12
    );
}

/** 유효한 시작·종료 연월에서 종료가 앞서는지 확인한다. 아직 입력 중인 잘못된 값은 거짓으로 반환한다. */
export function isEndMonthBeforeStartMonth(
    startYear: string,
    startMonth: string,
    endYear: string,
    endMonth: string
) {
    if (
        !isValidYearMonth(startYear, startMonth) ||
        !isValidYearMonth(endYear, endMonth)
    ) {
        return false;
    }

    // 연월의 범위를 확인한 뒤 순서 비교용 숫자로 만들면 월이 한 자리여도 연도 경계가 유지된다.
    const startValue = Number(startYear) * 100 + Number(startMonth);
    const endValue = Number(endYear) * 100 + Number(endMonth);

    return endValue < startValue;
}

/** 새 고정비의 기본값이나 기존 고정비의 편집 값을 반환한다. 옵션 목록에 없는 저장값은 직접 입력 필드에 유지한다. */
export function getInitialValues(
    fixedCost: AccountBookFixedCost | null | undefined,
    categoryOptions: AccountBookCategory[],
    storeOptions: AccountBookStoreSuggestion[],
    now: Date = new Date(),
) {
    const currentYearMonth = getCurrentYearMonth(now);

    if (!fixedCost) {
        return {
            title: "",
            storeName: STORE_NONE_VALUE,
            directStoreName: "",
            category: "",
            directCategory: "",
            amount: "",
            paymentDay: "1",
            startYear: currentYearMonth.year,
            startMonth: currentYearMonth.month,
            endYear: "",
            endMonth: "",
            memo: "",
        };
    }

    // 먼저 현재 선택지에 옛 값이 있는지 확인한 뒤 폼의 선택 키와 직접 입력 내용을 함께 채운다.
    const hasStore =
        !!fixedCost.storeName &&
        storeOptions.some((store) => store.storeName === fixedCost.storeName);

    const hasCategory = categoryOptions.some(
        (category) => category.name === fixedCost.category
    );

    return {
        title: fixedCost.title,
        storeName: !fixedCost.storeName
            ? STORE_NONE_VALUE
            : hasStore
                ? fixedCost.storeName
                : DIRECT_INPUT_VALUE,
        directStoreName:
            fixedCost.storeName && !hasStore ? fixedCost.storeName : "",
        category: hasCategory ? fixedCost.category : DIRECT_INPUT_VALUE,
        directCategory: hasCategory ? "" : fixedCost.category,
        amount: String(fixedCost.amount),
        paymentDay: String(fixedCost.paymentDay),
        startYear: String(fixedCost.startYear),
        startMonth: String(fixedCost.startMonth),
        endYear: fixedCost.endYear ? String(fixedCost.endYear) : "",
        endMonth: fixedCost.endMonth ? String(fixedCost.endMonth) : "",
        memo: fixedCost.memo ?? "",
    };
}
