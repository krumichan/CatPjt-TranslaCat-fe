import type { DashboardPeriod } from "@/types/language-learning/dashboard";

// ローカル時刻の年月日を日付文字列に変換する。UTC 変換で日付をずらさない。
function formatLocalDate(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

/** 基準日を含む 7 日または 30 日の期間をローカル日付で返す。受け取った Date は変更しない。 */
export function resolvePeriod(period: DashboardPeriod, now: Date = new Date()) {
    const to = new Date(now);
    const from = new Date(to);

    // 基準日を含めるため、日数から 1 を引いた分だけ開始日を戻す。
    from.setDate(to.getDate() - (period === "7d" ? 6 : 29));

    return { from: formatLocalDate(from), to: formatLocalDate(to) };
}
