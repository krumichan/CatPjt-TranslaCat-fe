import { novelTranslation, type NovelTargetLanguage } from "@/features/novel/translationLanguage";

export interface NovelTextValue {
    rawJa: string;
    ja: string;
    ko: string | null;
    translatedText?: string | null;
    targetLanguage?: NovelTargetLanguage | "ja";
}

export interface NovelDisplayRow {
    language: "ja" | "ko" | "en";
    content: string;
}

/** 주어진 UI 언어와 번역 대상을 기준으로 원문·번역의 표시 행을 만든다.
 * 해당 언어의 번역이 없으면 원문을 반환하고, 학습 UI는 사용 가능한 두 언어를 함께 표시한다.
 */
export function novelDisplayRows(
    value: NovelTextValue,
    locale: string,
    target: NovelTargetLanguage = "ko"
): NovelDisplayRow[] {
    const source = value.ja.trim() ? value.ja : value.rawJa;
    const translation = novelTranslation(value, target);

    // 기존 일본어 UI의 원문 표시는 유지한다. 명시적인 영어 선택은 UI 언어와 독립적이다.
    if ((locale === "ja" && target === "ko") || !translation) return [{ language: "ja", content: source }];
    if (locale === "learning") return [{ language: "ja", content: source }, { language: target, content: translation }];
    return [{ language: target, content: translation }];
}
