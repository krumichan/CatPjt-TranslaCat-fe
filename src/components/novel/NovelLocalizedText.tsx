import { novelDisplayRows, type NovelDisplayRow, type NovelTextValue } from "@/features/novel/localeText";
import type { NovelTargetLanguage } from "@/features/novel/translationLanguage";
import { JapaneseText } from "./JapaneseText";

export default function NovelLocalizedText({ value, locale, targetLanguage = "ko" }: { value: NovelTextValue; locale: string; targetLanguage?: NovelTargetLanguage }) {
    const rows = novelDisplayRows(value, locale, targetLanguage);
    const renderRow = (row: NovelDisplayRow, secondary: boolean) => row.language === "ja"
        ? <JapaneseText key="ja" content={row.content} />
        : <span key={row.language} lang={row.language} className={`whitespace-pre-wrap ${row.language === "ko" ? "break-keep" : "wrap-break-word"} ${secondary ? "text-[0.85em] text-gray-500 dark:text-zinc-400 border-t pt-1" : ""}`}>{row.content}</span>;

    if (rows.length === 1) return renderRow(rows[0], false);
    return <span className="flex flex-col gap-1.5 w-full min-w-0">{rows.map((row, index) => renderRow(row, index > 0))}</span>;
}
