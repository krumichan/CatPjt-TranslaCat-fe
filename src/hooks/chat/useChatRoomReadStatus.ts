"use client";

import { useCallback, useEffect, useRef } from "react";

import { usePageActivity } from "@/hooks/chat/usePageActivity";
import { chatService } from "@/services/chat/chatService";
import type { ChatReadUpdatedEvent } from "@/types/chatWebSocket";

const READ_REQUEST_DEBOUNCE_MS = 180;

interface UseChatRoomReadStatusParams {
    roomId: number;
    enabled: boolean;
}

/**
 * 表示中の部屋で、画面がアクティブなときに有効なメッセージ ID を既読として送る。
 * 表示通知はまとめ、手動の既読は待ち時間を省く。サーバーが確定した位置より前へは戻さない。
 */
export function useChatRoomReadStatus({
    roomId,
    enabled,
}: UseChatRoomReadStatusParams) {
    const isPageActive = usePageActivity();
    const isPageActiveRef = useRef(isPageActive);
    const isRequestInFlightRef = useRef(false);
    const pendingMessageIdRef = useRef<number | null>(null);
    const lastSucceededMessageIdRef = useRef(0);
    const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const isMountedRef = useRef(true);

    const clearDebounceTimer = useCallback(() => {
        if (debounceTimerRef.current !== null) {
            clearTimeout(debounceTimerRef.current);
            debounceTimerRef.current = null;
        }
    }, []);

    const flushReadRequest = useCallback(async () => {
        if (
            !enabled ||
            !isPageActiveRef.current ||
            isRequestInFlightRef.current
        ) {
            return;
        }

        // 有効な未送信の位置を選び、要求が重ならないようロックしてから送る。
        const targetMessageId = pendingMessageIdRef.current;

        if (
            targetMessageId === null ||
            targetMessageId <= lastSucceededMessageIdRef.current
        ) {
            return;
        }

        pendingMessageIdRef.current = null;
        isRequestInFlightRef.current = true;

        let succeeded = false;

        try {
            const response = await chatService.markRoomAsRead(roomId, {
                lastReadMessageId: targetMessageId,
            });

            lastSucceededMessageIdRef.current = Math.max(
                lastSucceededMessageIdRef.current,
                response.lastReadMessageId,
            );
            succeeded = true;
        } catch (error) {
            console.error("Failed to update chat read status.", error);
            // 失敗した位置を戻し、待機中に見えたさらに新しい位置があればそちらを保持する。
            pendingMessageIdRef.current = Math.max(
                pendingMessageIdRef.current ?? 0,
                targetMessageId,
            );
        } finally {
            isRequestInFlightRef.current = false;
        }

        // 成功応答に含まれる位置は送信待ちから消し、さらに進んだ分だけ次の要求にする。
        if (
            succeeded &&
            pendingMessageIdRef.current !== null &&
            pendingMessageIdRef.current <= lastSucceededMessageIdRef.current
        ) {
            pendingMessageIdRef.current = null;
        }

        if (
            succeeded &&
            isMountedRef.current &&
            isPageActiveRef.current &&
            pendingMessageIdRef.current !== null &&
            pendingMessageIdRef.current > lastSucceededMessageIdRef.current
        ) {
            void flushReadRequest();
        }
    }, [enabled, roomId]);

    const scheduleRead = useCallback(
        (messageId: number) => {
            if (
                !enabled ||
                !Number.isSafeInteger(messageId) ||
                messageId <= 0 ||
                messageId <= lastSucceededMessageIdRef.current
            ) {
                return;
            }

            pendingMessageIdRef.current = Math.max(
                pendingMessageIdRef.current ?? 0,
                messageId,
            );

            // 背景にいる間は送信を予約せず、復帰時に最新の候補を使う。
            if (!isPageActiveRef.current) {
                return;
            }

            clearDebounceTimer();
            debounceTimerRef.current = setTimeout(() => {
                debounceTimerRef.current = null;
                void flushReadRequest();
            }, READ_REQUEST_DEBOUNCE_MS);
        },
        [clearDebounceTimer, enabled, flushReadRequest],
    );

    const markReadImmediately = useCallback(
        async (messageId: number) => {
            if (
                !enabled ||
                !isPageActiveRef.current ||
                !Number.isSafeInteger(messageId) ||
                messageId <= 0 ||
                messageId <= lastSucceededMessageIdRef.current
            ) {
                return;
            }

            pendingMessageIdRef.current = Math.max(
                pendingMessageIdRef.current ?? 0,
                messageId,
            );
            // 予約送信を止め、その候補を即時要求とまとめて重複を抑える。
            clearDebounceTimer();
            await flushReadRequest();
        },
        [clearDebounceTimer, enabled, flushReadRequest],
    );

    const handleReadUpdated = useCallback(
        (event: ChatReadUpdatedEvent) => {
            if (event.chatRoomId !== roomId) {
                return;
            }

            lastSucceededMessageIdRef.current = Math.max(
                lastSucceededMessageIdRef.current,
                event.lastReadMessageId,
            );

            if (
                pendingMessageIdRef.current !== null &&
                pendingMessageIdRef.current <=
                lastSucceededMessageIdRef.current
            ) {
                pendingMessageIdRef.current = null;
            }
        },
        [roomId],
    );

    useEffect(() => {
        isPageActiveRef.current = isPageActive;

        if (!isPageActive) {
            clearDebounceTimer();
            return;
        }

        if (
            pendingMessageIdRef.current !== null &&
            pendingMessageIdRef.current > lastSucceededMessageIdRef.current
        ) {
            void flushReadRequest();
        }
    }, [clearDebounceTimer, flushReadRequest, isPageActive]);

    useEffect(() => {
        isMountedRef.current = true;

        return () => {
            isMountedRef.current = false;
            clearDebounceTimer();
        };
    }, [clearDebounceTimer]);

    useEffect(() => {
        lastSucceededMessageIdRef.current = 0;
        pendingMessageIdRef.current = null;
        clearDebounceTimer();
    }, [clearDebounceTimer, roomId]);

    return {
        isPageActive,
        handleMessageVisible: scheduleRead,
        markReadImmediately,
        handleReadUpdated,
    };
}
