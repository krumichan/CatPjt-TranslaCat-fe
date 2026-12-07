// Account-book storage supports eight fractional digits. These helpers only
// aggregate displayed amounts; exchange-rate calculation remains on the server.
const SCALE = 8;

/** 십진 금액을 최대 소수 8자리의 정수 단위로 바꾼다. 범위나 정밀도가 맞지 않는 금액은 오류를 던진다. */
export function decimalToUnits(value: number | string): bigint {
    const match = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i.exec(String(value));
    if (!match) throw new Error("Invalid decimal amount.");
    // 소수 길이와 지수로 이동할 자릿수를 정한다. 이 값이 유효할 때만 정수 거듭제곱을 계산한다.
    const fraction = match[3] ?? "";
    const shift = SCALE - fraction.length + Number(match[4] ?? 0);
    if (!Number.isSafeInteger(shift) || Math.abs(shift) > 100) throw new Error("Invalid decimal scale.");
    // 나눗셈이 필요한 경우에는 정수 단위로 자르기 전에 나머지를 검사해 금액을 조용히 반올림하지 않게 한다.
    const unsigned = BigInt(match[2] + fraction);
    if (
        shift < 0
        && unsigned % (BigInt(10) ** BigInt(-shift)) !== BigInt(0)
    )
        throw new Error("Amount exceeds storage precision.");
    const units = shift >= 0 ? unsigned * BigInt(10) ** BigInt(shift) : unsigned / BigInt(10) ** BigInt(-shift);
    return match[1] ? -units : units;
}

/** 정수 단위 금액을 지수 표기 없이 십진 문자열로 변환한다. 소수부의 불필요한 끝자리 0은 제거한다. */
export function unitsToDecimal(units: bigint): string {
    // 자릿수 패딩과 소수부 분리를 절댓값에서 끝낸 뒤 결과에 부호를 한 번 붙인다.
    const negative = units < BigInt(0);
    const digits = (negative ? -units : units).toString().padStart(SCALE + 1, "0");
    const fraction = digits.slice(-SCALE).replace(/0+$/, "");
    return `${negative ? "-" : ""}${digits.slice(0, -SCALE)}${fraction ? `.${fraction}` : ""}`;
}

export function sumDecimalAmounts(amounts: (number | string)[]): string {
    return unitsToDecimal(amounts.reduce<bigint>((sum, amount) => sum + decimalToUnits(amount), BigInt(0)));
}
