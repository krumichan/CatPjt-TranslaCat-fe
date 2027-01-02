import type { Translation } from "./engine";

/** 원문과 번역문 모두 로컬 사전의 표기가 원래 문장과 정확히 일치할 때만 후리가나를 붙인다. */
export function JapaneseText({ value, enabled }: { value: Translation; enabled: boolean }) {
    const { text, ruby } = value;
    if (!enabled || ruby.map(([word]) => word).join("") !== text) return text;

    return ruby.map(([word, reading], index) => reading
        ? <ruby key={index}>{word}<rt className="text-[0.55em] text-teal-700 dark:text-teal-300">{reading}</rt></ruby>
        : word);
}
