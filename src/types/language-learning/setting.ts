import type { ListeningTaskType } from "@/types/language-learning/listening";

export const LISTENING_VOICE_IDS = ["fish-audio-01", "fish-audio-02"] as const;
export type ListeningVoiceId = typeof LISTENING_VOICE_IDS[number];

/** リスニング設定に保存できる音声プリセットか判定する。 */
export function isListeningVoiceId(value: unknown): value is ListeningVoiceId {
    return LISTENING_VOICE_IDS.some((id) => id === value);
}

export interface LanguageLearningUserSetting {
    originLanguage: string | null;
    learningLanguage: string | null;
    feedbackLanguage?: string | null;
    timezone: string;
    dailySentenceCount: number;
    dailySpeakingGoalMinutes: number;
    speakingVoiceId: string | null;
    listeningVoiceId?: ListeningVoiceId | null;
    speakingPlaybackSpeed: string | null;
    dailyListeningGoalCount: number;
    defaultListeningTaskTypes: ListeningTaskType[];
    pendingOriginLanguage: string | null;
    pendingLearningLanguage: string | null;
    pendingFeedbackLanguage?: string | null;
    pendingTimezone: string | null;
    pendingDailySentenceCount: number | null;
    pendingDailySpeakingGoalMinutes: number | null;
    pendingDailyListeningGoalCount: number | null;
    pendingEffectiveDate: string | null;
    minDailySentenceCount: number;
    maxDailySentenceCount: number;
    minDailySpeakingGoalMinutes: number;
    maxDailySpeakingGoalMinutes: number;
    minDailyListeningGoalCount: number;
    maxDailyListeningGoalCount: number;
    configured: boolean;
}

export interface LanguageLearningUserSettingUpdateRequest {
    originLanguage: string;
    learningLanguage: string;
    feedbackLanguage: string;
    timezone: string;
    dailySentenceCount: number;
    dailySpeakingGoalMinutes: number;
    speakingVoiceId: string;
    listeningVoiceId?: ListeningVoiceId;
    speakingPlaybackSpeed: string;
    dailyListeningGoalCount: number;
    defaultListeningTaskTypes: ListeningTaskType[];
}

export interface LanguageLearningAdminSetting {
    defaultDailySentenceCount: number;
    minDailySentenceCount: number;
    maxDailySentenceCount: number;
    dailyKeywordMaxCount: number;
    reviewAvailableDays: number;
    levelRecheckRecommendationDays: number;
    adaptiveWritingEnabled: boolean;
    aiEvaluationEnabled: boolean;
    speakingEnabled: boolean;
    speakingEvaluationEnabled: boolean;
    defaultDailySpeakingGoalMinutes: number;
    minDailySpeakingGoalMinutes: number;
    maxDailySpeakingGoalMinutes: number;
    dailySpeakingHardLimitMinutes: number;
    dailySpeakingSessionLimit: number;
    maxSessionMinutes: number;
    maxTurnsPerSession: number;
    minValidAudioSeconds: number;
    maxTurnAudioSeconds: number;
    maxAudioFileBytes: number;
    rawAudioRetentionDays: number;
    reportedAudioRetentionDays: number;
    activeSessionResumeHours: number;
    automaticRetryLimitPerStage: number;
    manualRetryLimitPerStage: number;
    sttTimeoutSeconds: number;
    ttsTimeoutSeconds: number;
    evaluationTimeoutSeconds: number;
    levelTestQuestionPoolReplenishmentEnabled: boolean;
}

export type LanguageLearningAdminSettingUpdateRequest =
    LanguageLearningAdminSetting;
