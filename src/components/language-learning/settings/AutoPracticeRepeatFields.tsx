import { CalendarDays } from "lucide-react";
import { useTranslations } from "next-intl";

import type { PracticeSchedule } from "@/services/language-learning/autoPracticeService";

const repeatOptions = ["DAILY", "WEEKLY", "MONTHLY"] as const;
const weekdays = [0, 1, 2, 3, 4, 5, 6];
const monthDays = Array.from({ length: 31 }, (_, index) => index + 1);
const choice = "min-h-11 rounded-xl border px-1 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-blue-500";
const selected = " border-blue-600 bg-blue-600 text-white";
const unselected = " border-slate-200 bg-white text-slate-700 hover:border-blue-300 dark:border-blue-300/15 dark:bg-[#20364e] dark:text-slate-200";

/** 日付グループの選択を保持し、押された値だけを切り替える。 */
function toggle(values: number[], value: number): number[] {
    return values.includes(value) ? values.filter((item) => item !== value) : [...values, value];
}

/** Web AI と同じ曜日・日付・月末を、サーバーの日課設定で選択する。 */
/**
 * 指定された繰り返し条件を表示し、曜日・日付・月末の編集結果を `onChange` へ返す。繰り返し種別を変えたときは前の種別の条件を引き継がない。
 */
export function AutoPracticeRepeatFields({
    schedule, onChange,
}: {
    schedule: PracticeSchedule;
    onChange: (schedule: PracticeSchedule) => void;
}) {
    const t = useTranslations("LanguageLearning.settings.webAi");
    const selectedWeekdays = schedule.weekdays ?? [];
    const selectedMonthDays = schedule.monthDays ?? [];

    return (
        <div className="min-w-0 space-y-2">
            <div className="grid grid-cols-3 gap-1" role="group" aria-label={t("recurrenceLabel")}>
                {repeatOptions.map((repeat) => (
                    <button key={repeat} type="button" aria-pressed={schedule.repeat === repeat}
                        className={choice + (schedule.repeat === repeat ? selected : unselected)}
                        onClick={() => { if (repeat !== schedule.repeat) onChange({ repeat }); }}>
                        {t(`recurrence.${repeat}`)}
                    </button>
                ))}
            </div>

            {schedule.repeat === "DAILY" && (
                <p className="flex items-center gap-2 px-1 text-xs text-slate-600 dark:text-slate-300">
                    <CalendarDays className="h-4 w-4 shrink-0" aria-hidden="true" />{t("dailyHelp")}
                </p>
            )}
            {schedule.repeat === "WEEKLY" && (
                <fieldset className="min-w-0">
                    <legend className="sr-only">{t("weekdayLabel")}</legend>
                    <div className="grid grid-cols-7 gap-1">
                        {weekdays.map((day) => (
                            <button key={day} type="button" aria-pressed={selectedWeekdays.includes(day)}
                                className={choice + (selectedWeekdays.includes(day) ? selected : unselected)}
                                onClick={() => onChange({ ...schedule, weekdays: toggle(selectedWeekdays, day) })}>
                                {t(`weekday.${day}`)}
                            </button>
                        ))}
                    </div>
                </fieldset>
            )}
            {schedule.repeat === "MONTHLY" && (
                <fieldset className="min-w-0 space-y-2">
                    <legend className="sr-only">{t("monthDayLabel")}</legend>
                    <div className="grid grid-cols-7 gap-1">
                        {monthDays.map((day) => (
                            <button key={day} type="button" aria-pressed={selectedMonthDays.includes(day)}
                                className={choice + (selectedMonthDays.includes(day) ? selected : unselected)}
                                onClick={() => onChange({ ...schedule, monthDays: toggle(selectedMonthDays, day) })}>
                                {day}
                            </button>
                        ))}
                    </div>
                    <label className="flex min-h-10 items-center gap-2 text-xs font-bold">
                        <input type="checkbox" checked={!!schedule.includeLastDay}
                            onChange={(event) => onChange({ ...schedule, includeLastDay: event.target.checked })} />
                        {t("includeLastDay")}
                    </label>
                    <p className="text-xs text-slate-600 dark:text-slate-300">{t("missingMonthDayHelp")}</p>
                </fieldset>
            )}
        </div>
    );
}
