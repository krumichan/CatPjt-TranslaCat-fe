export type NovelTargetLanguage = "ko" | "en";
export const NOVEL_VOICES = ["marin", "cedar", "fish-audio-01", "fish-audio-02", "qwen-prepared-01", "qwen-prepared-02"] as const;
export type NovelVoice = typeof NOVEL_VOICES[number];

export type NovelVoiceCatalog = {
    defaultVoice: NovelVoice;
    voices: { id: NovelVoice; languages: string[] }[];
    aliases: Partial<Record<NovelVoice, NovelVoice>>;
};

// 내장 리더와 이전 서버의 저장값에만 적용할 호환 목록이다.
export const legacyVoiceCatalog: NovelVoiceCatalog = {
    defaultVoice: "marin",
    voices: [
        { id: "marin", languages: ["ja", "ko", "en"] },
        { id: "qwen-prepared-01", languages: ["ja"] },
        { id: "qwen-prepared-02", languages: ["ja"] },
    ],
    aliases: { "fish-audio-01": "qwen-prepared-01", "fish-audio-02": "qwen-prepared-02" },
};

// 현재 플레이어가 음원 응답과 캐시 정책을 검증할 수 있는 ID만 요청한다.
function knownVoice(value: unknown): value is NovelVoice {
    return NOVEL_VOICES.some(id => id === value);
}

/** 서버의 음성 목록과 단일 단계 별칭을 검사한다. 손상된 설정으로 저장된 취향을 덮어쓰지 않는다. */
export function parseVoiceCatalog(raw: unknown): NovelVoiceCatalog {
    const data = raw as Partial<NovelVoiceCatalog> | null;
    if (!data || !knownVoice(data.defaultVoice) || !Array.isArray(data.voices)
        || !data.aliases || typeof data.aliases !== "object" || Array.isArray(data.aliases)) {
        throw new Error("INVALID_NOVEL_VOICE_CATALOG");
    }

    // 알 수 없는 신규 음성은 기존 플레이어에서 숨기고, 같은 ID가 중복되는 정책은 거절한다.
    const voices: NovelVoiceCatalog["voices"] = [];
    for (const item of data.voices) {
        if (!knownVoice(item?.id)) continue;
        if (voices.some(voice => voice.id === item.id) || !Array.isArray(item.languages)
            || !item.languages.length || !item.languages.every(lang => typeof lang === "string")) {
            throw new Error("INVALID_NOVEL_VOICE_CATALOG");
        }
        voices.push({ id: item.id, languages: [...item.languages] });
    }

    // 기본 음성은 모든 번역 언어를 지원해야 하며, 별칭은 목록에 있는 최종 ID만 가리킨다.
    const fallback = voices.find(item => item.id === data.defaultVoice);
    if (!fallback || !["ja", "ko", "en"].every(lang => fallback.languages.includes(lang))) {
        throw new Error("INVALID_NOVEL_VOICE_CATALOG");
    }
    const aliases: NovelVoiceCatalog["aliases"] = {};
    for (const [source, target] of Object.entries(data.aliases)) {
        if (!knownVoice(source)) continue;
        if (source === data.defaultVoice || !knownVoice(target) || !voices.some(item => item.id === target)
            || Object.hasOwn(data.aliases, target)) throw new Error("INVALID_NOVEL_VOICE_ALIAS");
        aliases[source] = target;
    }
    return { defaultVoice: data.defaultVoice, voices, aliases };
}

/** 저장값을 현재 제공 중인 음성으로 복원한다. 원래 설정은 사용자가 바꿀 때만 저장한다. */
export function novelVoice(value: string | null | undefined, catalog = legacyVoiceCatalog): NovelVoice {
    if (!knownVoice(value)) return catalog.defaultVoice;
    const selected = catalog.aliases[value] ?? value;
    return catalog.voices.some(item => item.id === selected) ? selected : catalog.defaultVoice;
}

/** 선택한 음성이 현재 언어를 지원하지 않으면 해당 서비스의 기본 음성을 사용한다. */
export function narrationVoice(voice: NovelVoice, language: string, catalog = legacyVoiceCatalog): NovelVoice {
    return catalog.voices.some(item => item.id === voice && item.languages.includes(language))
        ? voice : catalog.defaultVoice;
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
