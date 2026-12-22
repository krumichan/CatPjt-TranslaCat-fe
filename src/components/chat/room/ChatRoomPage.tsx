"use client";

import { ChatRoomSmartPage } from "@/components/chat/room/ChatRoomSmartPage";
import { ChatRoomDirectory } from "@/components/chat/room/ChatRoomDirectory";

interface ChatRoomPageProps {
    roomId: number;
    initialFirstUnreadMessageId?: number | null;
}

/** 방 전환과 첫 미확인 메시지는 기존 화면에 위임하고 데스크톱 목록은 별도로 스크롤한다. */
export function ChatRoomPage({
    roomId,
    initialFirstUnreadMessageId = null,
}: ChatRoomPageProps) {
    return (
        <div className="flex h-full min-h-0 min-w-0 overflow-hidden">
            <ChatRoomDirectory roomId={roomId} />
            <div className="h-full min-h-0 min-w-0 flex-1">
                <ChatRoomSmartPage
                    roomId={roomId}
                    initialFirstUnreadMessageId={initialFirstUnreadMessageId}
                />
            </div>
        </div>
    );
}
