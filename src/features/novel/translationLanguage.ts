export type NovelTargetLanguage = "ko" | "en";
export const NOVEL_VOICES = ["marin", "cedar", "fish-audio-01", "fish-audio-02", "qwen-prepared-01", "qwen-prepared-02"] as const;
export type NovelVoice = typeof NOVEL_VOICES[number];

/** 브라우저 설정과 재생 요청에서 허용하는 소설 보이스를 판별한다. */
export function novelVoice(value: string | null | undefined): NovelVoice {
    if (value === "fish-audio-01") return "qwen-prepared-01";
    if (value === "fish-audio-02") return "qwen-prepared-02";
    return value === "qwen-prepared-01" || value === "qwen-prepared-02" ? value : "marin";
}

/** 일본어 전용 보이스를 고른 경우 번역문에는 기존 Marin을 적용한다. */
export function narrationVoice(voice: NovelVoice, language: string): NovelVoice {
    return language !== "ja" && (voice.startsWith("fish-audio-") || voice.startsWith("qwen-prepared-"))
        ? "marin" : voice;
}

export interface NovelTranslationValue {
    ko: string | null;
    translatedText?: string | null;
    targetLanguage?: NovelTargetLanguage | "ja";
}

export function novelTargetLanguage(value: string | null | undefined): NovelTargetLanguage {
    return value === "en" ? "en" : "ko";
}

export function supportsNovelTranslation(platform: string) {
    // 두 사이트 모두 같은 내장 번역·복구·사전·음성 경로를 사용한다.
    return ["syosetu", "syosyetu", "kakuyomu"].includes(platform.toLowerCase());
}

/** 요청한 번역 언어에 속하는 본문만 반환한다. 언어가 다르거나 본문이 비어 있으면 null이다. */
export function novelTranslation(value: NovelTranslationValue, target: NovelTargetLanguage = "ko") {
    // 언어가 없는 구 응답은 한국어에서만 허용한다. 영어 화면에 ko 필드를 재사용하지 않는다.
    if (
        (target === "en" && value.targetLanguage !== "en") ||
        (value.targetLanguage && value.targetLanguage !== target)
    ) return null;
    const translated = value.translatedText ?? (target === "ko" ? value.ko : null);
    return translated?.trim() ? translated : null;
}

/** 소설 링크의 기존 쿼리를 보존하면서 번역 대상을 반영한다. 기본 한국어에서는 별도 대상 키를 제거한다. */
export function withNovelTarget(path: string, target: NovelTargetLanguage) {
    const [pathname, search = ""] = path.split("?");
    const query = new URLSearchParams(search);
    if (target === "en") query.set("novelTarget", target);
    else query.delete("novelTarget");
    return `${pathname}${query.size ? `?${query}` : ""}`;
}
