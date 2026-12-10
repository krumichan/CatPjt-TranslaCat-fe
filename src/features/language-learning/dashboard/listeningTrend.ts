
/** 日付文字列を比較してキーごとの最新項目を返す。同日なら入力の後ろの項目を採用する。 */
export function latestBy<T extends { date: string }>(items: T[], keyOf: (item: T) => string) {
    const map = new Map<string, T>();

    for (const item of items) {
        const key = keyOf(item);
        const current = map.get(key);
        if (!current || current.date <= item.date) map.set(key, item);
    }
    return map;
}
