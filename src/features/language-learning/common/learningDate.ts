
/** 指定の IANA タイムゾーンで学習日の YYYY-MM-DD を返す。不正なタイムゾーンや日時は Intl の例外として伝える。 */
export function resolveLearningDate(timezone: string, now: Date = new Date()): string {
    const parts = new Intl.DateTimeFormat("en-US", {
        timeZone: timezone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).formatToParts(now);

    // 書式の表示順には依存せず、型名で年月日を取得する。
    const values = Object.fromEntries(
        parts.map((part) => [part.type, part.value]),
    );

    return `${values.year}-${values.month}-${values.day}`;
}
