"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { useRouter } from "@/navigation";
import {
    API_RESPONSE_ERROR_EVENT,
    type ApiResponseErrorEventDetail,
} from "@/services/common/apiErrorEvent";

const BANNED_ERROR_CODES = new Set([
    "OPEN_CHAT_BANNED",
    "OPEN_CHAT_MEMBER_BANNED",
]);

interface UseOpenChatBannedRecoveryParams {
    roomId: number;
    enabled: boolean;
    onBeforeRedirect?: () => void;
}

/**
 * 現在の公開チャットが退出制限を受けたとき、呼び出し元の後処理を経て通知付きの部屋詳細へ置き換える。
 * 同じ部屋への通知が重なっても遷移は一度に抑える。
 */
export function useOpenChatBannedRecovery({
    roomId,
    enabled,
    onBeforeRedirect,
}: UseOpenChatBannedRecoveryParams) {
    const router = useRouter();
    const handledRoomIdRef = useRef<number | null>(null);
    const [bannedRoomId, setBannedRoomId] = useState<number | null>(null);

    const handleBanned = useCallback(() => {
        if (!enabled || handledRoomIdRef.current === roomId) {
            return;
        }

        // 後処理や遷移を呼ぶ前に処理済みと記録し、続けて届く通知を吸収する。
        handledRoomIdRef.current = roomId;
        setBannedRoomId(roomId);
        onBeforeRedirect?.();
        router.replace(`/chat/open/${roomId}?notice=banned`);
    }, [enabled, onBeforeRedirect, roomId, router]);

    // 有効な間だけ全体の API エラーを購読し、現在の部屋に適用できる退出制限を選ぶ。
    useEffect(() => {
        if (!enabled) {
            return;
        }

        const handleApiError = (event: Event) => {
            const detail = (
                event as CustomEvent<ApiResponseErrorEventDetail>
            ).detail;

            if (!detail || !BANNED_ERROR_CODES.has(detail.errorCode ?? "")) {
                return;
            }

            // URL が付く通知なら、別の部屋の失敗を表示中の部屋に適用しない。
            const roomPathMatches =
                !detail.url ||
                detail.url.includes(`/chat/open-rooms/${roomId}`) ||
                detail.url.includes(`/chat/rooms/${roomId}`);

            if (roomPathMatches) {
                handleBanned();
            }
        };

        window.addEventListener(API_RESPONSE_ERROR_EVENT, handleApiError);
        return () =>
            window.removeEventListener(API_RESPONSE_ERROR_EVENT, handleApiError);
    }, [enabled, handleBanned, roomId]);

    return {
        isBanned: enabled && bannedRoomId === roomId,
        handleBanned,
    };
}
