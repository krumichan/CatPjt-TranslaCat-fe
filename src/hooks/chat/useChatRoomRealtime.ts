"use client";

import { useCallback } from "react";

import { useChatRoomWebSocket } from "@/hooks/chat/useChatRoomWebSocket";
import type {
    ChatMessage,
    ChatMessageTranslation,
} from "@/types/chat";
import type {
    ChatMemberReadUpdatedEvent,
    ChatPresenceChangedEvent,
    ChatReadUpdatedEvent,
    ChatRoomMembersChangedEvent,
    OpenChatMemberBannedEvent,
    OpenChatMemberRoleUpdatedEvent,
    OpenChatProfileUpdatedEvent,
    OpenChatRoomClosedEvent,
} from "@/types/chatWebSocket";

interface UseChatRoomRealtimeParams {
    roomId: number;
    accessToken: string | null;
    enabled?: boolean;
    openChatEventsEnabled?: boolean;
    isRestSending: boolean;
    restSendErrorCode: string | null;
    appendMessage: (message: ChatMessage) => void;
    applyTranslationCompleted: (
        messageId: number,
        translation: ChatMessageTranslation,
    ) => void;
    syncLatestMessages: () => Promise<void>;
    onReadUpdated?: (event: ChatReadUpdatedEvent) => void;
    onMemberReadUpdated?: (
        event: ChatMemberReadUpdatedEvent,
    ) => void;
    onRoomMembersChanged?: (
        event: ChatRoomMembersChangedEvent,
    ) => void;
    onPresenceChanged?: (event: ChatPresenceChangedEvent) => void;
    onOpenChatProfileUpdated?: (
        event: OpenChatProfileUpdatedEvent,
    ) => void;
    onOpenChatMemberRoleUpdated?: (
        event: OpenChatMemberRoleUpdatedEvent,
    ) => void;
    onOpenChatMemberBanned?: (
        event: OpenChatMemberBannedEvent,
    ) => void;
    onCurrentUserOpenChatMemberBanned?: (
        event: OpenChatMemberBannedEvent,
    ) => void;
    onOpenChatRoomClosed?: (
        event: OpenChatRoomClosedEvent,
    ) => void;
    sendRestMessage: (
        content: string,
    ) => Promise<boolean>;
}

/**
 * 指定の部屋を購読し、受信メッセージ・翻訳更新・再接続を呼び出し元の状態に渡す。
 * 送信時点で接続していれば WebSocket を使い、未接続時は呼び出し元から渡された HTTP 送信を使う。
 */
export function useChatRoomRealtime({
    roomId,
    accessToken,
    enabled = true,
    openChatEventsEnabled = false,
    isRestSending,
    restSendErrorCode,
    appendMessage,
    applyTranslationCompleted,
    syncLatestMessages,
    onReadUpdated,
    onMemberReadUpdated,
    onRoomMembersChanged,
    onPresenceChanged,
    onOpenChatProfileUpdated,
    onOpenChatMemberRoleUpdated,
    onOpenChatMemberBanned,
    onCurrentUserOpenChatMemberBanned,
    onOpenChatRoomClosed,
    sendRestMessage,
}: UseChatRoomRealtimeParams) {
    const handleMessageCreated = useCallback(
        (message: ChatMessage) => {
            appendMessage(message);
        },
        [appendMessage],
    );

    const handleTranslationCompleted =
        useCallback(
            (
                messageId: number,
                translation: ChatMessageTranslation,
            ) => {
                applyTranslationCompleted(
                    messageId,
                    translation,
                );
            },
            [applyTranslationCompleted],
        );

    // イベントを状態更新のコールバックへ結び、再接続後は最新メッセージと同期する。
    const {
        connectionStatus,
        isConnected,
        isSending: isWebSocketSending,
        sendErrorCode: webSocketSendErrorCode,
        sendMessage: sendWebSocketMessage,
    } = useChatRoomWebSocket({
        roomId,
        accessToken,
        enabled,
        openChatEventsEnabled,
        onMessageCreated: handleMessageCreated,
        onTranslationCompleted:
            handleTranslationCompleted,
        onReadUpdated,
        onMemberReadUpdated,
        onRoomMembersChanged,
        onPresenceChanged,
        onOpenChatProfileUpdated,
        onOpenChatMemberRoleUpdated,
        onOpenChatMemberBanned,
        onCurrentUserOpenChatMemberBanned,
        onOpenChatRoomClosed,
        onReconnectSyncRequested:
            syncLatestMessages,
    });

    const sendMessage = useCallback(
        async (content: string) => {
            // 同じ送信を二つの経路へ出さず、接続の有無で送信先を決める。
            if (isConnected) {
                return sendWebSocketMessage(content);
            }

            return sendRestMessage(content);
        },
        [
            isConnected,
            sendRestMessage,
            sendWebSocketMessage,
        ],
    );

    return {
        connectionStatus,
        isConnected,
        isSending: isConnected
            ? isWebSocketSending
            : isRestSending,
        sendErrorCode:
            webSocketSendErrorCode ??
            restSendErrorCode,
        sendMessage,
    };
}
