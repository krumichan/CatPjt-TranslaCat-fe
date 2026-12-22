"use client";

import { useQuery } from "@/hooks/useQuery";
import { chatNotificationService } from "@/services/chat/chatNotificationService";
import { chatService } from "@/services/chat/chatService";

// 알림 벨이 주기 갱신과 실시간 구독을 소유한다. 방 목록은 같은 로그인 세션의 캐시만 구독한다.
const passive = { dedupingInterval: 5000, revalidateOnFocus: false, revalidateIfStale: false };

/** 방 제목·유형·참여자 정보는 현재 로그인 세션의 방 목록 응답에서만 읽는다. */
export function useChatRoomDirectory(sessionId: string | null, config = passive) {
    return useQuery({
        keys: ["chat-notification-room-directory", sessionId] as const,
        fetcher: () => chatService.getRooms(),
        config,
    });
}

/** 알림 벨과 같은 서버 목록을 공유해 읽음 변경 시 별도 소켓 없이 배지를 갱신한다. */
export function useChatInbox(sessionId: string | null, config = passive) {
    return useQuery({
        keys: ["chat-notification-chats", sessionId] as const,
        fetcher: () => chatNotificationService.getChats(),
        config,
    });
}
