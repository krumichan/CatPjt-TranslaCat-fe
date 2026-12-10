"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { chatAiService } from "@/services/chat/chatAiService";
import type { ChatRoomAiSetting } from "@/types/chat";

export type ChatAiRoomDisplayPolicyLoadErrorCode = "LOAD_FAILED";

interface UseChatAiRoomDisplayPolicyParams {
    roomId: number;
    enabled: boolean;
}

/**
 * 有効な間だけ部屋の AI 表示設定を取得し、設定・読み込み状態・失敗コード・再取得操作を返す。
 * 部屋の切り替えや無効化で以前の要求を失効させ、現在の設定に反映しない。
 */
export function useChatAiRoomDisplayPolicy({
    roomId,
    enabled,
}: UseChatAiRoomDisplayPolicyParams) {
    const [setting, setSetting] = useState<ChatRoomAiSetting | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [loadErrorCode, setLoadErrorCode] =
        useState<ChatAiRoomDisplayPolicyLoadErrorCode | null>(null);
    const requestSequenceRef = useRef(0);

    const reload = useCallback(async () => {
        if (!enabled) {
            setSetting(null);
            setLoadErrorCode(null);
            setIsLoading(false);
            return false;
        }

        // 採番後に取得を始め、並行する以前の要求が現在の状態を変えないようにする。
        const requestSequence = ++requestSequenceRef.current;
        setIsLoading(true);
        setLoadErrorCode(null);

        try {
            const nextSetting = await chatAiService.getRoomSettings(roomId);

            if (requestSequence !== requestSequenceRef.current) {
                return false;
            }

            setSetting(nextSetting);
            return true;
        } catch (error) {
            console.error("Failed to load chat AI display policy.", error);

            if (requestSequence === requestSequenceRef.current) {
                setSetting(null);
                setLoadErrorCode("LOAD_FAILED");
            }

            return false;
        } finally {
            if (requestSequence === requestSequenceRef.current) {
                setIsLoading(false);
            }
        }
    }, [enabled, roomId]);

    // 有効になったら取得し、無効化時は進行中の応答を失効させた後に表示を消す。
    useEffect(() => {
        if (!enabled) {
            requestSequenceRef.current += 1;
            setSetting(null);
            setLoadErrorCode(null);
            setIsLoading(false);
            return;
        }

        void reload();
    }, [enabled, reload]);

    return {
        setting,
        isLoading,
        loadErrorCode,
        reload,
    };
}
