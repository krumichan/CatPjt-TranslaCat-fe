import { novelDisplayRows, type NovelDisplayRow, type NovelTextValue } from "@/features/novel/localeText";
import type { NovelTargetLanguage } from "@/features/novel/translationLanguage";
import { JapaneseText } from "./JapaneseText";

/** 소설 필드의 표시 언어를 정해 보조 행과 일본어 루비를 렌더링한다. 번역문은 해당 언어의 일반 텍스트로 표시한다. */
export default function NovelLocalizedText({ value, locale, targetLanguage = "ko" }: { value: NovelTextValue; locale: string; targetLanguage?: NovelTargetLanguage }) {
    const rows = novelDisplayRows(value, locale, targetLanguage);

    // 언어 행을 먼저 결정한 뒤 일본어 행에만 루비 파서를 적용한다.
    const renderRow = (row: NovelDisplayRow, secondary: boolean) => row.language === "ja"
        ? <JapaneseText key="ja" content={row.content} />
        : <span key={row.language} lang={row.language} className={`whitespace-pre-wrap ${row.language === "ko" ? "break-keep" : "wrap-break-word"} ${secondary ? "text-[0.85em] text-gray-500 dark:text-zinc-400 border-t pt-1" : ""}`}>{row.content}</span>;

    if (rows.length === 1) return renderRow(rows[0], false);
    return <span className="flex flex-col gap-1.5 w-full min-w-0">{rows.map((row, index) => renderRow(row, index > 0))}</span>;
}
