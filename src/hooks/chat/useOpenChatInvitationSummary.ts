"use client";

import { useSession } from "next-auth/react";
import { useEffect } from "react";

import { useQuery } from "@/hooks/useQuery";
import { openChatInvitationService } from "@/services/chat/openChatInvitationService";
import {
    OPEN_CHAT_INVITATION_CHANGED,
} from "@/utils/chat/openChatInvitation";

/**
 * 현재 로그인 세션의 공개 채팅 초대 미읽음 수와 조회 상태를 반환한다.
 * 세션이 없으면 조회를 멈추고, 서버 응답 전에는 배지에 0을 제공한다.
 */
export function useOpenChatInvitationSummary() {
    const { data: session } = useSession();
    const loginSessionId = session?.loginSessionId ?? null;
    // 로그인 세션으로 캐시를 구분해 계정 전환 직후 이전 배지가 재사용되지 않게 한다.
    const accountKey = loginSessionId
        ? `${loginSessionId}:${session?.user?.email?.trim().toLowerCase() ?? ""}`
        : null;

    // 화면이 활성화된 동안 주기적으로 확인하고, 로그인 세션이 없는 때는 조회를 막는다.
    const query = useQuery({
        keys: ["open-chat-invitation-summary", accountKey] as const,
        fetcher: () => {
            if (loginSessionId === null) {
                throw new Error("OPEN invitation summary requires a login session.");
            }
            return openChatInvitationService.summary(loginSessionId);
        },
        enabled: accountKey !== null,
        config: {
            revalidateOnMount: true,
            revalidateOnFocus: true,
            refreshInterval: 30000,
            refreshWhenHidden: false,
            refreshWhenOffline: false,
            shouldRetryOnError: false,
        },
    });
    const { mutate } = query;

    useEffect(() => {
        if (accountKey === null) {
            return;
        }

        // WebSocket 알림과 수신함 읽음 변경 후 서버 값으로 다시 수렴한다.
        const refresh = () => {
            void mutate((current) => current, true);
        };

        window.addEventListener(OPEN_CHAT_INVITATION_CHANGED, refresh);
        return () => {
            window.removeEventListener(OPEN_CHAT_INVITATION_CHANGED, refresh);
        };
    }, [accountKey, mutate]);

    return {
        unreadCount: query.data?.unreadCount ?? 0,
        isLoading: query.isLoading,
        isError: Boolean(query.isError),
    };
}
