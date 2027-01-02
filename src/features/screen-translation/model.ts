export const SCREEN_PATH = "/screen-translation";
export const SCREEN_SETTINGS = "/settings/screen-translation";
export const WORKER_PATH = "/workers/screen/v1";

export type ModelId = "basic" | "game" | "quality";
export type Device = "gpu" | "cpu";
export type Language = "ja" | "ko";
export type SourceLanguage = Language | "auto";
export type TargetLanguage = Language | "opposite";
export type Region = { x: number; y: number; w: number; h: number };
export type Preferences = {
    sourceLanguage: SourceLanguage;
    targetLanguage: TargetLanguage;
    model: ModelId;
    device: Device;
    fontSize: number;
    showRuby: boolean;
    whole: boolean;
};

export const defaults: Preferences = {
    sourceLanguage: "auto",
    targetLanguage: "opposite",
    model: "basic",
    device: "gpu",
    fontSize: 24,
    showRuby: true,
    whole: true,
};

/** 계정별 설정에서 지원하는 필드만 복원한다. 화면과 번역 기록은 저장하지 않는다. */
export function parsePreferences(value: Partial<Preferences> | null): Preferences {
    const source = value?.sourceLanguage;
    const target = value?.targetLanguage;
    const font = value?.fontSize;
    return {
        sourceLanguage: source === "ko" || source === "ja" ? source : "auto",
        targetLanguage: target === "ko" || target === "ja" ? target : "opposite",
        model: value?.model === "game" || value?.model === "quality" ? value.model : defaults.model,
        device: value?.device === "cpu" ? "cpu" : "gpu",
        fontSize: typeof font === "number" && Number.isFinite(font) ? Math.min(48, Math.max(14, font)) : defaults.fontSize,
        showRuby: value?.showRuby !== false,
        whole: value?.whole !== false,
    };
}

/** 자동 감지에서 출력 언어를 고정하면 이미 해당 언어인 문장은 원문만 표시한다. */
export function translationTarget(source: Language, target: TargetLanguage): Language | null {
    if (source === target) return null;
    return source === "ja" ? "ko" : "ja";
}
