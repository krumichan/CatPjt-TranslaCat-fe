import type { CurrencyCode } from "@/types/accountBook";

type MoneyValue = number | string | null | undefined;

function getLocaleByCurrencyCode(currencyCode: CurrencyCode) {
    switch (currencyCode) {
        case "JPY": return "ja-JP";
        case "KRW": return "ko-KR";
        default: return "en-US";
    }
}

function validAmount(amount: MoneyValue): string | number | null {
    if (typeof amount === "string" && /^-?\d+(?:\.\d+)?$/.test(amount.trim()))
        return amount.trim();
    return typeof amount === "number" && Number.isFinite(amount) ? amount : null;
}

// 명시 소수 단위가 유효하면 먼저 사용하고, 그 외에는 Intl 통화 단위 또는 기본 정밀도를 반환한다.
function fractionDigits(currencyCode: CurrencyCode, decimalPlaces?: number): number {
    if (Number.isInteger(decimalPlaces) && decimalPlaces! >= 0 && decimalPlaces! <= 8)
        return decimalPlaces!;


    // 사용자가 가진 단위가 없을 때만 통화 기본 단위를 조회한다.
    try {
        return new Intl.NumberFormat(getLocaleByCurrencyCode(currencyCode), {
            style: "currency", currency: currencyCode,
        }).resolvedOptions().maximumFractionDigits ?? 8;
    } catch {
        // 통화 미확인 후보도 원래 숫자를 볼 수 있게 소수 정밀도를 보존한다.
        return 8;
    }
}

/** 유효한 금액을 통화별 자리수의 숫자 표기로 만든다. 표시할 값이 없거나 숫자가 아니면 대시를 반환한다. */
export function formatAmountNumber(amount: MoneyValue, currencyCode: CurrencyCode, decimalPlaces?: number): string {
    const value = validAmount(amount);
    if (value == null)
        return "—";

    // 표시 규칙을 정한 뒤 원래 금액을 넘겨 서버의 정확한 십진 문자열을 유지한다.
    const formatter = new Intl.NumberFormat(getLocaleByCurrencyCode(currencyCode), {
        minimumFractionDigits: 0,
        maximumFractionDigits: fractionDigits(currencyCode, decimalPlaces),
    });
    // Decimal 문자열을 Number로 바꾸지 않아 큰 금액의 자릿수를 잃지 않는다.
    return (formatter.format as (value: number | string) => string)(value);
}

/** 금액과 통화를 지역화한다. Intl에서 통화 표기를 만들 수 없으면 숫자와 ISO 코드를 결합한다. */
export function formatAmount(amount: MoneyValue, currencyCode: CurrencyCode, decimalPlaces?: number): string {
    const value = validAmount(amount);
    if (value == null)
        return "—";

    // 통화별 소수 단위를 적용하되 표시를 위한 뒤쪽 0은 채우지 않는다.
    try {
        const formatter = new Intl.NumberFormat(getLocaleByCurrencyCode(currencyCode), {
            style: "currency", currency: currencyCode,
            minimumFractionDigits: 0,
            maximumFractionDigits: fractionDigits(currencyCode, decimalPlaces),
        });
        return (formatter.format as (value: number | string) => string)(value);
    } catch {
        return formatReceiptAmount(value, currencyCode, decimalPlaces);
    }
}

/** 원통화/환산액을 구분하는 영수증 화면은 숫자 뒤에 ISO 통화 코드를 붙인다. */
export function formatReceiptAmount(amount: MoneyValue, currencyCode: CurrencyCode, decimalPlaces?: number): string {
    const number = formatAmountNumber(amount, currencyCode, decimalPlaces);
    return currencyCode ? `${number} ${currencyCode}` : number;
}

/** 환율은 금액의 소수 단위로 반올림하지 않고 유효한 모든 자릿수를 보여 준다. */
export function formatExchangeRate(rate: MoneyValue): string {
    const value = validAmount(rate);
    if (value == null)
        return "—";

    // 유효성 확인을 마친 원문에서 표시용 끝자리 0만 제거한다. 유효 자릿수는 반올림하지 않는다.
    const [whole, fraction] = String(value).split(".");
    const significant = fraction?.replace(/0+$/, "");
    return significant ? `${whole}.${significant}` : whole;
}
