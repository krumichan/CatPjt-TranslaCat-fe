"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { getApiErrorCode } from "@/services/common/responseParser";
import { openChatService } from "@/services/chat/openChatService";
import type { OpenChatRoomDetail } from "@/types/chat";

export type OpenChatRoomDetailLoadErrorCode =
    | "NOT_FOUND"
    | "LOAD_FAILED";

interface UseOpenChatRoomDetailResult {
    room: OpenChatRoomDetail | null;
    isLoading: boolean;
    loadErrorCode: OpenChatRoomDetailLoadErrorCode | null;
    reload: () => Promise<OpenChatRoomDetail | null>;
    applyRoom: (room: OpenChatRoomDetail) => void;
}

function mapLoadError(error: unknown): OpenChatRoomDetailLoadErrorCode {
    return getApiErrorCode(error) === "OPEN_CHAT_ROOM_NOT_FOUND"
        ? "NOT_FOUND"
        : "LOAD_FAILED";
}

/**
 * 指定の公開チャットの詳細と取得状態を返す。再取得時の戻り値は最新の部屋か `null` で、
 * 利用側は操作 API が返した詳細を `applyRoom` で直接反映できる。
 */
export function useOpenChatRoomDetail(
    roomId: number,
): UseOpenChatRoomDetailResult {
    const [room, setRoom] = useState<OpenChatRoomDetail | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [loadErrorCode, setLoadErrorCode] =
        useState<OpenChatRoomDetailLoadErrorCode | null>(null);
    const requestSequenceRef = useRef(0);

    const reload = useCallback(async () => {
        // 部屋変更と手動再取得が重なっても、先に始めた応答が現在の表示を上書きしないようにする。
        const requestSequence = ++requestSequenceRef.current;
        setIsLoading(true);
        setLoadErrorCode(null);

        try {
            const detail = await openChatService.getRoomDetail(roomId);

            if (requestSequence !== requestSequenceRef.current) {
                return null;
            }

            // 最新の要求であることを確認した後だけ表示と戻り値に同じ詳細を使う。
            setRoom(detail);
            return detail;
        } catch (error) {
            if (requestSequence !== requestSequenceRef.current) {
                return null;
            }

            console.error("Failed to load OPEN room detail.", error);
            setRoom(null);
            setLoadErrorCode(mapLoadError(error));
            return null;
        } finally {
            if (requestSequence === requestSequenceRef.current) {
                setIsLoading(false);
            }
        }
    }, [roomId]);

    useEffect(() => {
        void reload();
    }, [reload]);

    // 参加などの更新 API が成功した直後、取得を待たずにその詳細を表示する。
    const applyRoom = useCallback((nextRoom: OpenChatRoomDetail) => {
        setRoom(nextRoom);
        setLoadErrorCode(null);
    }, []);

    return {
        room,
        isLoading,
        loadErrorCode,
        reload,
        applyRoom,
    };
}
