"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { SPEAKING_VOICE_OPTIONS } from "@/constants/language-learning/speaking";
import { isValidListeningTaskSelection } from "@/features/language-learning/listening/taskSelection";
import { notifyLanguageLearningSetupUpdated } from "@/features/language-learning/web-ai/webAiPrerequisites";
import { languageLearningSettingService } from "@/services/language-learning/languageLearningSettingService";
import type { ListeningTaskType } from "@/types/language-learning/listening";
import type { LanguageLearningUserSetting } from "@/types/language-learning/setting";

export interface LanguageLearningSettingFormValue {
    originLanguage: string;
    learningLanguage: string;
    feedbackLanguage: string;
    timezone: string;
    dailySentenceCount: number;
    dailySpeakingGoalMinutes: number;
    speakingVoiceId: string;
    speakingPlaybackSpeed: string;
    dailyListeningGoalCount: number;
    defaultListeningTaskTypes: ListeningTaskType[];
}

type LanguageLearningSettingSaveMode = "INITIAL" | "NEXT_DAY";

interface UseLanguageLearningUserSettingFormOptions {
    setting: LanguageLearningUserSetting | null;
    onUpdated: (
        setting: LanguageLearningUserSetting,
    ) => Promise<unknown> | unknown;
}

function toFormValue(
    setting: LanguageLearningUserSetting,
): LanguageLearningSettingFormValue {
    return {
        originLanguage:
            setting.pendingOriginLanguage ?? setting.originLanguage ?? "ko",
        learningLanguage:
            setting.pendingLearningLanguage ?? setting.learningLanguage ?? "ja",
        feedbackLanguage:
            setting.pendingFeedbackLanguage ??
            setting.feedbackLanguage ??
            setting.originLanguage ??
            "ko",
        timezone:
            setting.pendingTimezone ??
            setting.timezone ??
            Intl.DateTimeFormat().resolvedOptions().timeZone,
        dailySentenceCount:
            setting.pendingDailySentenceCount ?? setting.dailySentenceCount,
        dailySpeakingGoalMinutes:
            setting.pendingDailySpeakingGoalMinutes ??
            setting.dailySpeakingGoalMinutes,

        // 音声は有効な現在値から選ぶ。保存された ID が既存の選択肢にない場合は既定値を使う。
        speakingVoiceId: SPEAKING_VOICE_OPTIONS.some((voice) => voice.id === setting.speakingVoiceId)
            ? (setting.speakingVoiceId ?? SPEAKING_VOICE_OPTIONS[0].id)
            : SPEAKING_VOICE_OPTIONS[0].id,
        speakingPlaybackSpeed:
            setting.speakingPlaybackSpeed?.trim() || "NORMAL",
        dailyListeningGoalCount:
            setting.pendingDailyListeningGoalCount ??
            setting.dailyListeningGoalCount,
        defaultListeningTaskTypes:
            setting.defaultListeningTaskTypes?.length > 0
                ? [...setting.defaultListeningTaskTypes]
                : ["DICTATION"],
    };
}

export function useLanguageLearningUserSettingForm({
    setting,
    onUpdated,
}: UseLanguageLearningUserSettingFormOptions) {
    const [form, setForm] =
        useState<LanguageLearningSettingFormValue | null>(null);
    const [isSaving, setIsSaving] = useState(false);
    const [saveError, setSaveError] = useState(false);
    const [saved, setSaved] = useState(false);
    const [saveMode, setSaveMode] =
        useState<LanguageLearningSettingSaveMode | null>(null);

    useEffect(() => {
        if (setting) {
            setForm(toFormValue(setting));
        }
    }, [setting]);

    const isValid = useMemo(() => {
        if (!form || !setting) return false;

        return (
            form.originLanguage.trim().length > 0 &&
            form.learningLanguage.trim().length > 0 &&
            form.feedbackLanguage.trim().length > 0 &&
            form.originLanguage !== form.learningLanguage &&
            form.timezone.trim().length > 0 &&
            Number.isInteger(form.dailySentenceCount) &&
            form.dailySentenceCount >= setting.minDailySentenceCount &&
            form.dailySentenceCount <= setting.maxDailySentenceCount &&
            Number.isInteger(form.dailySpeakingGoalMinutes) &&
            form.dailySpeakingGoalMinutes >=
            setting.minDailySpeakingGoalMinutes &&
            form.dailySpeakingGoalMinutes <=
            setting.maxDailySpeakingGoalMinutes &&
            form.speakingVoiceId.trim().length > 0 &&
            form.speakingPlaybackSpeed.trim().length > 0 &&
            Number.isInteger(form.dailyListeningGoalCount) &&
            form.dailyListeningGoalCount >= setting.minDailyListeningGoalCount &&
            form.dailyListeningGoalCount <= setting.maxDailyListeningGoalCount &&
            isValidListeningTaskSelection(form.defaultListeningTaskTypes)
        );
    }, [form, setting]);

    const update = useCallback(
        <K extends keyof LanguageLearningSettingFormValue>(
            key: K,
            value: LanguageLearningSettingFormValue[K],
        ) => {
            setSaved(false);
            setSaveMode(null);
            setSaveError(false);
            setForm((current) =>
                current ? { ...current, [key]: value } : current,
            );
        },
        [],
    );

    const save = useCallback(async () => {
        if (!form || !isValid || isSaving) return false;

        setIsSaving(true);
        setSaveError(false);
        setSaved(false);
        setSaveMode(null);

        const nextSaveMode: LanguageLearningSettingSaveMode =
            setting?.configured === true ? "NEXT_DAY" : "INITIAL";

        try {
            const updated = await languageLearningSettingService.update({
                ...form,
                originLanguage: form.originLanguage.trim(),
                learningLanguage: form.learningLanguage.trim(),
                feedbackLanguage: form.feedbackLanguage.trim(),
                timezone: form.timezone.trim(),
            });
            await onUpdated(updated);
            notifyLanguageLearningSetupUpdated();
            setForm(toFormValue(updated));
            setSaveMode(nextSaveMode);
            setSaved(true);
            return true;
        } catch (error) {
            console.error(
                "Failed to update language learning setting.",
                error,
            );
            setSaveError(true);
            return false;
        } finally {
            setIsSaving(false);
        }
    }, [form, isSaving, isValid, onUpdated, setting?.configured]);

    return {
        form,
        isValid,
        isSaving,
        saveError,
        saved,
        saveMode,
        update,
        save,
    };
}

export type LanguageLearningUserSettingFormController = ReturnType<
    typeof useLanguageLearningUserSettingForm
>;
