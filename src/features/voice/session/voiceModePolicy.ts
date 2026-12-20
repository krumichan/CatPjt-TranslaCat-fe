import type {
    VoiceChannel,
    VoiceLanguage,
    VoiceMode,
    VoiceProcessingMode,
    VoiceSessionCreateRequest,
    VoiceSourceLanguageMode,
} from "@/types/voice";

/** 音声設定の編集状態。会議言語が空なら通常の片方向翻訳を使う。 */
export type VoiceSessionSetupState = {
    mode: VoiceMode;
    processingMode: VoiceProcessingMode;
    sourceLanguageMode: VoiceSourceLanguageMode;
    targetLanguage: VoiceLanguage;
    meetingLanguages: VoiceLanguage[];
    saveTranscript: boolean;
    manualSourceLanguages: Partial<Record<VoiceChannel, VoiceLanguage>>;
};

export const DEFAULT_VOICE_SESSION_SETUP: VoiceSessionSetupState = {
    mode: "MIC",
    processingMode: "LIVE",
    sourceLanguageMode: "AUTO",
    targetLanguage: "ko",
    meetingLanguages: [],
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

/** 基本の訳先を先頭に置く。既存の会議言語を訳先に切り替えた場合は元の訳先と交換する。 */
export function orderMeetingLanguages(
    selected: VoiceLanguage[],
    target: VoiceLanguage,
): VoiceLanguage[] {
    // 未選択は双方向翻訳が無効なため、自動的に言語を追加しない。
    const [previous, ...others] = selected;
    if (!previous) return [];

    // 同じ言語を重複させず、逆方向の訳先と残りの言語の優先順位を保つ。
    const partners = others.map((language) => language === target ? previous : language);
    return Array.from(new Set([target, ...partners]));
}

/** 自動検出で会議言語を選び始めた場合、逆方向の訳先が決まるまで開始できない。 */
export function hasVoiceTranslationPair(setup: VoiceSessionSetupState): boolean {
    return setup.sourceLanguageMode !== "AUTO"
        || orderMeetingLanguages(setup.meetingLanguages, setup.targetLanguage).length !== 1;
}

/** 選択済み設定を作成要求に変換する。手動ではチャンネルの入力言語だけ、自動では選択した会議言語だけを渡す。 */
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

    // 会議言語を使わない既存のセッションでは追加フィールドを送らない。
    const meetingLanguages = orderMeetingLanguages(setup.meetingLanguages, setup.targetLanguage);
    return {
        mode: setup.mode,
        processingMode: setup.processingMode,
        sourceLanguageMode: setup.sourceLanguageMode,
        targetLanguage: setup.targetLanguage,
        ...(setup.sourceLanguageMode === "AUTO" && meetingLanguages.length >= 2 ? { meetingLanguages } : {}),
        saveTranscript: setup.saveTranscript,
        manualSourceLanguages,
    };
}
