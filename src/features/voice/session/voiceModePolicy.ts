import type {
    VoiceChannel,
    VoiceLanguage,
    VoiceMode,
    VoiceProcessingMode,
    VoiceSessionCreateRequest,
    VoiceSourceLanguageMode,
} from "@/types/voice";

export type VoiceSessionSetupState = {
    mode: VoiceMode;
    processingMode: VoiceProcessingMode;
    sourceLanguageMode: VoiceSourceLanguageMode;
    targetLanguage: VoiceLanguage;
    saveTranscript: boolean;
    manualSourceLanguages: Partial<Record<VoiceChannel, VoiceLanguage>>;
};

export const DEFAULT_VOICE_SESSION_SETUP: VoiceSessionSetupState = {
    mode: "MIC",
    processingMode: "LIVE",
    sourceLanguageMode: "AUTO",
    targetLanguage: "ko",
    saveTranscript: true,
    manualSourceLanguages: {
        SELF: "ja",
        REMOTE: "ja",
    },
};

export function channelsForVoiceMode(mode: VoiceMode): VoiceChannel[] {
    switch (mode) {
        case "MIC":
            return ["SELF"];
        case "MEDIA":
            return ["REMOTE"];
        case "MEETING":
            return ["SELF", "REMOTE"];
    }
}

/** 選択済み設定をサーバーの作成要求に変換する。手動入力のときだけ、モードで有効なチャンネルの言語を送る。 */
export function toVoiceSessionCreateRequest(
    setup: VoiceSessionSetupState,
): VoiceSessionCreateRequest {
    const manualSourceLanguages: Partial<Record<VoiceChannel, VoiceLanguage>> = {};

    // 自動判定に切り替えた後も画面には手動値が残り得るため、モード確認後に必要な値だけコピーする。
    if (setup.sourceLanguageMode === "MANUAL") {
        for (const channel of channelsForVoiceMode(setup.mode)) {
            const language = setup.manualSourceLanguages[channel];
            if (language) manualSourceLanguages[channel] = language;
        }
    }

    return {
        mode: setup.mode,
        processingMode: setup.processingMode,
        sourceLanguageMode: setup.sourceLanguageMode,
        targetLanguage: setup.targetLanguage,
        saveTranscript: setup.saveTranscript,
        manualSourceLanguages,
    };
}
