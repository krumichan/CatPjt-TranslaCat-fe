import type {
    ChatDefaultLanguageSettings,
    ChatLanguageSettings,
    ChatLanguageSettingsSource,
    ChatLanguageSettingsUpdateRequest,
} from "@/types/chat";

export const SYSTEM_DEFAULT_CHAT_LANGUAGE_SETTINGS = {
    originalLanguageCode: "ko",
    translationLanguageCode: "ja",
    showOriginal: true,
    showTranslation: true,
} as const;

export function normalizeLanguageCode(value: string): string {
    return value.trim().toLowerCase();
}

/** 저장할 채팅 언어 코드를 정규화해 새 요청으로 반환한다. 원문·번역 표시 선택은 그대로 유지한다. */
export function normalizeChatLanguageSettingsRequest(
    request: ChatLanguageSettingsUpdateRequest,
): ChatLanguageSettingsUpdateRequest {
    return {
        originalLanguageCode: normalizeLanguageCode(
            request.originalLanguageCode,
        ),
        translationLanguageCode: normalizeLanguageCode(
            request.translationLanguageCode,
        ),
        showOriginal: request.showOriginal,
        showTranslation: request.showTranslation,
    };
}

export function toSystemDefaultChatLanguageSettings(
    userId = 0,
): ChatDefaultLanguageSettings {
    return {
        userId,
        ...SYSTEM_DEFAULT_CHAT_LANGUAGE_SETTINGS,
        source: "SYSTEM",
    };
}

/** 기본 설정의 언어 코드와 출처 표기를 채운 복사본을 만든다. 기존 계정 및 표시값은 입력에서 가져온다. */
export function withDefaultLanguageSettingsSource(
    settings: ChatDefaultLanguageSettings,
    source: ChatLanguageSettingsSource = "DEFAULT",
): ChatDefaultLanguageSettings {
    return {
        ...settings,
        originalLanguageCode: normalizeLanguageCode(
            settings.originalLanguageCode,
        ),
        translationLanguageCode: normalizeLanguageCode(
            settings.translationLanguageCode,
        ),
        source,
    };
}

/** 방 ID와 현재 기본 설정의 표시값을 합쳐 방 응답 형식으로 반환한다. 누락된 기본값은 시스템 설정에서 가져온다. */
export function toRoomScopedLanguageSettings(
    roomId: number,
    defaultSettings: ChatDefaultLanguageSettings | null,
    source: ChatLanguageSettingsSource,
): ChatLanguageSettings {
    // nullish 대체로 표시 설정의 false를 보존한다. 값이 실제로 없는 경우에만 시스템 기본값을 참조한다.
    return {
        chatRoomId: roomId,
        userId: defaultSettings?.userId ?? 0,
        originalLanguageCode:
            defaultSettings?.originalLanguageCode ??
            SYSTEM_DEFAULT_CHAT_LANGUAGE_SETTINGS.originalLanguageCode,
        translationLanguageCode:
            defaultSettings?.translationLanguageCode ??
            SYSTEM_DEFAULT_CHAT_LANGUAGE_SETTINGS.translationLanguageCode,
        showOriginal:
            defaultSettings?.showOriginal ??
            SYSTEM_DEFAULT_CHAT_LANGUAGE_SETTINGS.showOriginal,
        showTranslation:
            defaultSettings?.showTranslation ??
            SYSTEM_DEFAULT_CHAT_LANGUAGE_SETTINGS.showTranslation,
        roomLanguageSettingApplied: source === "ROOM_OVERRIDE",
        source,
    };
}

/** 방 설정의 언어를 정규화하고 출처와 방 재정의 여부를 같은 값에서 다시 만든다. */
export function withRoomLanguageSettingsSource(
    settings: ChatLanguageSettings,
    source: ChatLanguageSettingsSource = "ROOM_OVERRIDE",
): ChatLanguageSettings {
    return {
        ...settings,
        originalLanguageCode: normalizeLanguageCode(
            settings.originalLanguageCode,
        ),
        translationLanguageCode: normalizeLanguageCode(
            settings.translationLanguageCode,
        ),
        roomLanguageSettingApplied: source === "ROOM_OVERRIDE",
        source,
    };
}
