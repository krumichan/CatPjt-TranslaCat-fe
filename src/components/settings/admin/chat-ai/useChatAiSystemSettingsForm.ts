"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { useQuery } from "@/hooks/useQuery";
import { adminChatAiSettingService } from "@/services/admin/adminChatAiSettingService";
import type { ChatAiSystemSetting } from "@/types/chat";

export type ChatAiSystemNumberSettingKey = Exclude<
    keyof ChatAiSystemSetting,
    | "revivalAllowedStartTime"
    | "revivalAllowedEndTime"
    | "responseDelayEnabled"
>;

export type ChatAiSystemTimeSettingKey = Extract<
    keyof ChatAiSystemSetting,
    "revivalAllowedStartTime" | "revivalAllowedEndTime"
>;

export interface ChatAiSystemNumberField {
    key: ChatAiSystemNumberSettingKey;
    labelKey: string;
    min: number;
    max: number;
    step: number;
}

export const CHAT_AI_SYSTEM_NUMBER_FIELDS: readonly ChatAiSystemNumberField[] = [
    { key: "maxAiMembersPerRoom", labelKey: "members", min: 1, max: 50, step: 1 },
    { key: "conversationResponseRate", labelKey: "conversationRate", min: 0, max: 100, step: 1 },
    { key: "conversationCooldownSeconds", labelKey: "conversationCooldown", min: 0, max: 86400, step: 1 },
    { key: "conversationMinHumanMessagesAfterAi", labelKey: "minHumanMessages", min: 0, max: 100, step: 1 },
    { key: "responseDelayMinMillis", labelKey: "responseDelayMin", min: 100, max: 10000, step: 100 },
    { key: "responseDelayMaxMillis", labelKey: "responseDelayMax", min: 100, max: 10000, step: 100 },
    { key: "revivalFirstDelayHours", labelKey: "revivalFirst", min: 1, max: 8760, step: 1 },
    { key: "revivalSecondDelayHours", labelKey: "revivalSecond", min: 1, max: 8760, step: 1 },
    { key: "revivalThirdDelayHours", labelKey: "revivalThird", min: 1, max: 8760, step: 1 },
    { key: "contextMaxMessages", labelKey: "contextMessages", min: 1, max: 1000, step: 1 },
    { key: "contextMaxCharacters", labelKey: "contextCharacters", min: 100, max: 1000000, step: 100 },
    { key: "replyMaxCharacters", labelKey: "replyCharacters", min: 10, max: 100000, step: 10 },
    { key: "mentionRateLimitCount", labelKey: "mentionCount", min: 1, max: 1000, step: 1 },
    { key: "mentionRateLimitWindowSeconds", labelKey: "mentionWindow", min: 1, max: 86400, step: 1 },
];

/** チャット AI 設定の取得・下書き・保存状態を管理する。取得と保存に失敗した場合は各エラー状態を呼び出し元へ返す。 */
export function useChatAiSystemSettingsForm() {
    const query = useQuery({
        keys: ["admin-chat-ai-settings"] as const,
        fetcher: () => adminChatAiSettingService.getSettings(),
        config: { revalidateOnMount: true },
    });
    const [form, setForm] = useState<ChatAiSystemSetting | null>(null);
    const [isSaving, setIsSaving] = useState(false);
    const [saveError, setSaveError] = useState(false);
    const [saved, setSaved] = useState(false);

    // サーバーから設定が届いたときに下書きを更新し、取得前の値を保存に使わない。
    useEffect(() => {
        if (query.data) {
            setForm(query.data);
        }
    }, [query.data]);

    // 各数値の範囲に加えて、遅延の上下関係と同日内の有効時間帯を保存前に確認する。
    const isValid = useMemo(() => {
        if (!form) return false;

        const numbersValid = CHAT_AI_SYSTEM_NUMBER_FIELDS.every(
            ({ key, min, max }) => {
                const value = form[key];
                return (
                    typeof value === "number" &&
                    Number.isFinite(value) &&
                    Number.isInteger(value) &&
                    value >= min &&
                    value <= max
                );
            },
        );
        if (!numbersValid) return false;
        if (typeof form.responseDelayEnabled !== "boolean") return false;
        if (form.responseDelayMinMillis > form.responseDelayMaxMillis) return false;

        const start = form.revivalAllowedStartTime?.slice(0, 5) ?? "";
        const end = form.revivalAllowedEndTime?.slice(0, 5) ?? "";
        return (
            /^\d{2}:\d{2}$/.test(start) &&
            /^\d{2}:\d{2}$/.test(end) &&
            start < end
        );
    }, [form]);

    // 新しく編集した下書きに、前の保存の成功や失敗ラベルを残さない。
    const clearFeedback = useCallback(() => {
        setSaved(false);
        setSaveError(false);
    }, []);

    const updateNumber = useCallback(
        (key: ChatAiSystemNumberSettingKey, value: number) => {
            clearFeedback();
            setForm((current) =>
                current ? { ...current, [key]: value } : current,
            );
        },
        [clearFeedback],
    );

    const updateBoolean = useCallback(
        (key: "responseDelayEnabled", value: boolean) => {
            clearFeedback();
            setForm((current) =>
                current ? { ...current, [key]: value } : current,
            );
        },
        [clearFeedback],
    );

    const updateTime = useCallback(
        (key: ChatAiSystemTimeSettingKey, value: string) => {
            clearFeedback();
            setForm((current) =>
                current ? { ...current, [key]: value } : current,
            );
        },
        [clearFeedback],
    );

    /** 保存結果の表示を消して現在の設定を再取得する。 */
    const retry = useCallback(async () => {
        clearFeedback();
        await query.mutate(undefined, true);
    }, [clearFeedback, query]);

    /** 検証済みの下書きを保存し、返された設定をフォームとキャッシュへ反映する。 */
    const save = useCallback(async () => {
        if (!form || isSaving || !isValid) return;

        setIsSaving(true);
        setSaveError(false);
        setSaved(false);
        try {
            const updated = await adminChatAiSettingService.updateSettings(form);

            // 正本は保存結果なので、画面と共有キャッシュを更新した後で成功を表示する。
            setForm(updated);
            await query.mutate(updated, false);
            setSaved(true);
        } catch (error) {
            console.error("Failed to update chat AI system settings.", error);
            setSaveError(true);
        } finally {
            setIsSaving(false);
        }
    }, [form, isSaving, isValid, query]);

    return {
        // 一覧ではダイアログの未保存の入力と取得済み設定を区別する。
        persisted: query.data,
        form,
        fields: CHAT_AI_SYSTEM_NUMBER_FIELDS,
        isLoading: query.isLoading,
        isLoadError: query.isError,
        isSaving,
        saveError,
        saved,
        isValid,
        updateNumber,
        updateBoolean,
        updateTime,
        retry,
        save,
    };
}

export type ChatAiSystemSettingsFormController = ReturnType<
    typeof useChatAiSystemSettingsForm
>;
