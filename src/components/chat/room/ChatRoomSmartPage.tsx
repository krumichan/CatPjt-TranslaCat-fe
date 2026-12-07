"use client";

import { useEffect } from "react";

import { ChatRoomErrorState } from "@/components/chat/room/ChatRoomErrorState";
import { ChatRoomLoadingState } from "@/components/chat/room/ChatRoomLoadingState";
import { ChatRoomPageOverlays } from "@/components/chat/room/ChatRoomPageOverlays";
import { ChatRoomView } from "@/components/chat/room/ChatRoomView";
import { useChatRoomPageController } from "@/hooks/chat/useChatRoomPageController";

interface ChatRoomSmartPageProps {
    roomId: number;
    initialFirstUnreadMessageId?: number | null;
}

/** 指定ルームの取得状態を画面に反映し、本文とダイアログに同じ状態を渡す。初回の未読アンカーが確定したら URL から該当パラメーターを消す。 */
export function ChatRoomSmartPage({
    roomId,
    initialFirstUnreadMessageId = null,
}: ChatRoomSmartPageProps) {
    const controller = useChatRoomPageController(
        roomId,
        initialFirstUnreadMessageId,
    );

    // アンカーが適用可能になってから URL を整える。早く消すと初回の未読位置を失う可能性がある。
    useEffect(() => {
        if (
            controller.chatRoom.activeAnchorMessageId === null ||
            typeof window === "undefined"
        ) {
            return;
        }

        const nextSearchParams = new URLSearchParams(window.location.search);
        if (!nextSearchParams.has("firstUnreadMessageId")) {
            return;
        }

        nextSearchParams.delete("firstUnreadMessageId");
        const query = nextSearchParams.toString();
        // 再遷移を起こさず、他のクエリとハッシュは既存 URL から引き継ぐ。
        window.history.replaceState(
            window.history.state,
            "",
            `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`,
        );
    }, [controller.chatRoom.activeAnchorMessageId]);

    // ロード中と失敗を先に処理し、データがあるときにだけ本文や操作画面を作る。
    if (controller.chatRoom.isLoading) {
        return (
            <ChatRoomLoadingState
                message={controller.loadingMessage}
            />
        );
    }

    if (controller.chatRoom.loadErrorCode || !controller.chatRoom.room) {
        return (
            <ChatRoomErrorState
                title={controller.errorTitle}
                message={controller.loadErrorMessage}
                retryLabel={controller.retryLabel}
                onRetry={() => void controller.chatRoom.reload()}
            />
        );
    }

    return (
        <>
            <ChatRoomView
                room={controller.chatRoom.room}
                controller={controller}
            />
            <ChatRoomPageOverlays
                room={controller.chatRoom.room}
                controller={controller}
            />
        </>
    );
}
