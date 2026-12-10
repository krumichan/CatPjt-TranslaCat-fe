import { useCallback, useEffect, useState } from "react";

import {
    chatService,
    isChatApiNotFoundError,
} from "@/services/chat/chatService";
import type {
    ChatDefaultLanguageSettings,
    ChatDefaultLanguageSettingsUpdateRequest,
    ChatLanguageSettingsSource,
} from "@/types/chat";
import {
    normalizeChatLanguageSettingsRequest,
    toSystemDefaultChatLanguageSettings,
    withDefaultLanguageSettingsSource,
} from "@/utils/chat/chatLanguageSettings";

type ChatDefaultLanguageSettingsLoadErrorCode = "LOAD_FAILED";
type ChatDefaultLanguageSettingsSaveErrorCode = "SAVE_FAILED";

interface UseChatDefaultLanguageSettingsResult {
    settings: ChatDefaultLanguageSettings | null;
    resolvedSource: ChatLanguageSettingsSource | null;
    isLoading: boolean;
    isSaving: boolean;
    isSaved: boolean;
    loadErrorCode: ChatDefaultLanguageSettingsLoadErrorCode | null;
    saveErrorCode: ChatDefaultLanguageSettingsSaveErrorCode | null;
    reload: () => Promise<void>;
    saveSettings: (
        request: ChatDefaultLanguageSettingsUpdateRequest,
    ) => Promise<boolean>;
}

/**
 * 利用者の既定の言語設定と取得元を公開し、再取得と保存の操作を返す。
 * 未登録の場合だけシステム既定値を採用し、通信エラーは読み込み失敗として公開する。
 */
export function useChatDefaultLanguageSettings(): UseChatDefaultLanguageSettingsResult {
    const [settings, setSettings] =
        useState<ChatDefaultLanguageSettings | null>(null);
    const [resolvedSource, setResolvedSource] =
        useState<ChatLanguageSettingsSource | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);
    const [isSaved, setIsSaved] = useState(false);
    const [loadErrorCode, setLoadErrorCode] =
        useState<ChatDefaultLanguageSettingsLoadErrorCode | null>(null);
    const [saveErrorCode, setSaveErrorCode] =
        useState<ChatDefaultLanguageSettingsSaveErrorCode | null>(null);

    // 再取得のたび前回の保存表示を消し、新しい応答で設定の取得元を決める。
    const reload = useCallback(async () => {
        setIsLoading(true);
        setIsSaved(false);
        setLoadErrorCode(null);
        setSaveErrorCode(null);

        try {
            const response = await chatService.getMyDefaultLanguageSettings();
            const resolvedSettings = withDefaultLanguageSettingsSource(
                response,
                "DEFAULT",
            );
            setSettings(resolvedSettings);
            setResolvedSource("DEFAULT");
        } catch (error) {
            // 未登録は有効な状態なので、保存するまでシステム既定値を表示する。
            if (isChatApiNotFoundError(error)) {
                const systemSettings = toSystemDefaultChatLanguageSettings();
                setSettings(systemSettings);
                setResolvedSource("SYSTEM");
                return;
            }

            console.error(
                "Failed to load default chat language settings.",
                error,
            );
            setSettings(null);
            setResolvedSource(null);
            setLoadErrorCode("LOAD_FAILED");
        } finally {
            setIsLoading(false);
        }
    }, []);

    // 入力を正規化して保存し、成功時だけサーバーが確定した値に表示を更新する。
    const saveSettings = useCallback(
        async (request: ChatDefaultLanguageSettingsUpdateRequest) => {
            setIsSaving(true);
            setIsSaved(false);
            setSaveErrorCode(null);

            try {
                const response =
                    await chatService.updateMyDefaultLanguageSettings(
                        normalizeChatLanguageSettingsRequest(request),
                    );
                const resolvedSettings = withDefaultLanguageSettingsSource(
                    response,
                    "DEFAULT",
                );
                setSettings(resolvedSettings);
                setResolvedSource("DEFAULT");
                setIsSaved(true);
                return true;
            } catch (error) {
                console.error(
                    "Failed to update default chat language settings.",
                    error,
                );
                setSaveErrorCode("SAVE_FAILED");
                return false;
            } finally {
                setIsSaving(false);
            }
        },
        [],
    );

    // 初回の表示でも保存済みの最新値を取得する。
    useEffect(() => {
        void reload();
    }, [reload]);

    return {
        settings,
        resolvedSource,
        isLoading,
        isSaving,
        isSaved,
        loadErrorCode,
        saveErrorCode,
        reload,
        saveSettings,
    };
}
