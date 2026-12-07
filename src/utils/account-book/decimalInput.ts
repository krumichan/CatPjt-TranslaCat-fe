/** 입력값을 표시할 문자열로 바꾼다. 정수부에만 구분자를 넣고 소수부는 입력한 자리 그대로 유지한다. null과 undefined는 빈 문자열이다. */
export function formatDecimalInput(value: string | number | null | undefined): string {
    if (value == null) return "";
    const raw = String(value).replaceAll(",", "");
    if (!/^\d*(?:\.\d*)?$/.test(raw)) return raw;
    // 기존 구분자를 지운 뒤 소수점에서 나눠 숫자 변환 없이 자릿수와 입력 중인 소수점을 보존한다.
    const [integer, fraction] = raw.split(".");
    const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return fraction === undefined ? grouped : `${grouped || "0"}.${fraction}`;
}

export function isPositiveDecimal(value: string): boolean {
    return /^\d+(\.\d+)?$/.test(value.trim()) && /[1-9]/.test(value);
}

/** Input grouping is presentation only; retain all entered decimal digits. */
export function parsePositiveDecimalInput(value: string): string | null {
    const decimal = value.replaceAll(",", "").trim();
    return isPositiveDecimal(decimal) ? decimal : null;
}
