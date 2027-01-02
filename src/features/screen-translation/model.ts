export const SCREEN_PATH = "/screen-translation";
export const SCREEN_SETTINGS = "/settings/screen-translation";
export const WORKER_PATH = "/workers/screen/v1";

export type ModelId = "basic" | "game" | "quality";
export type Device = "gpu" | "cpu";
export type Region = { x: number; y: number; w: number; h: number };
export type Preferences = {
    model: ModelId;
    device: Device;
    fontSize: number;
    showRuby: boolean;
    whole: boolean;
};

export const defaults: Preferences = {
    model: "basic",
    device: "gpu",
    fontSize: 24,
    showRuby: true,
    whole: true,
};

/** 계정별 설정에서 지원하는 필드만 복원한다. 화면과 번역 기록은 저장하지 않는다. */
export function parsePreferences(value: Partial<Preferences> | null): Preferences {
    const font = value?.fontSize;
    return {
        model: value?.model === "game" || value?.model === "quality" ? value.model : defaults.model,
        device: value?.device === "cpu" ? "cpu" : "gpu",
        fontSize: typeof font === "number" && Number.isFinite(font) ? Math.min(48, Math.max(14, font)) : defaults.fontSize,
        showRuby: value?.showRuby !== false,
        whole: value?.whole !== false,
    };
}
