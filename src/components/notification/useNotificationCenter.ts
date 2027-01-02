"use client";

import { inform } from "@/components/common/PromptHost";
import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";

import { useQuery } from "@/hooks/useQuery";
import { useChatNotifications } from "@/hooks/chat/useChatNotifications";
import { useSupportNotifications } from "@/hooks/support/useSupportNotifications";
import type { AccountBookInvitation } from "@/types/accountBook";
import type { FriendRequest } from "@/types/social";
import type {
    ChatNotificationActivityItem,
    ChatNotificationChatItem,
} from "@/types/chatNotification";
import { accountBookInvitationService } from "@/services/account-book/accountBookInvitationService";
import { friendRequestService } from "@/services/friend/friendRequestService";

export type NotificationTab = "CHAT" | "ACTIVITY" | "INVITATION";
export type FriendRequestAction = "ACCEPT" | "REJECT" | "CANCEL";

const NOTIFICATION_QUERY_CONFIG = {
    revalidateOnMount: true,
    revalidateIfStale: true,
    revalidateOnFocus: true,
    refreshInterval: 30000,
    refreshWhenHidden: false,
    refreshWhenOffline: false,
    dedupingInterval: 5000,
};

/** 채팅·지원·초대의 상태와 탭별 미확인 수를 제공한다. 읽음 처리와 초대 조작을 출처별로 호출하고 실패 알림·진행 상태·재조회를 관리한다. */
export function useNotificationCenter() {
    const t = useTranslations("Notifications");
    const [activeTab, setActiveTab] =
        useState<NotificationTab>("CHAT");

    const [
        processingAccountBookInvitationId,
        setProcessingAccountBookInvitationId,
    ] = useState<number | null>(null);
    const [processingFriendRequestId, setProcessingFriendRequestId] =
        useState<number | null>(null);
    const [processingFriendRequestAction, setProcessingFriendRequestAction] =
        useState<FriendRequestAction | null>(null);

    // 읽음 상태는 채팅과 고객지원에서 관리하며, 초대 캐시는 각 요청 종류에 대해 별도로 조회한다.
    const chatNotification = useChatNotifications();
    const supportNotification = useSupportNotifications();

    const {
        data: accountBookInvitations = [],
        isLoading: isAccountBookInvitationLoading,
        isError: isAccountBookInvitationError,
        mutate: mutateAccountBookInvitations,
    } = useQuery({
        keys: ["received-account-book-invitations"] as const,
        fetcher: () =>
            accountBookInvitationService.listReceivedPendingInvitations(),
        config: NOTIFICATION_QUERY_CONFIG,
    });

    const {
        data: receivedFriendRequests = [],
        isLoading: isReceivedFriendRequestLoading,
        isError: isReceivedFriendRequestError,
        mutate: mutateReceivedFriendRequests,
    } = useQuery({
        keys: ["received-friend-requests"] as const,
        fetcher: () => friendRequestService.getReceivedPendingRequests(),
        config: NOTIFICATION_QUERY_CONFIG,
    });

    const {
        data: sentFriendRequests = [],
        isLoading: isSentFriendRequestLoading,
        isError: isSentFriendRequestError,
        mutate: mutateSentFriendRequests,
    } = useQuery({
        keys: ["sent-friend-requests"] as const,
        fetcher: () => friendRequestService.getSentPendingRequests(),
        config: NOTIFICATION_QUERY_CONFIG,
    });

    // 받은 요청만 새 초대로 계산한다. 내가 보낸 대기 요청은 목록에 남더라도 미확인 수에는 넣지 않는다.
    const invitationUnreadCount = useMemo(() => {
        return accountBookInvitations.length + receivedFriendRequests.length;
    }, [
        accountBookInvitations.length,
        receivedFriendRequests.length,
    ]);

    const unreadCount =
        invitationUnreadCount +
        chatNotification.summary.totalAttentionCount +
        supportNotification.unreadCount;

    const tabCounts = {
        CHAT: chatNotification.summary.unreadChatMessageCount,
        ACTIVITY:
            chatNotification.summary.unreadActivityCount +
            supportNotification.unreadCount,
        INVITATION: invitationUnreadCount,
    } satisfies Record<NotificationTab, number>;

    /** 출처별 알림을 다시 읽는다. 한 요청의 실패는 각 조회 상태에 남겨 다른 목록의 갱신을 기다릴 수 있게 한다. */
    const refreshNotifications = async () => {
        // 일부 출처의 조회가 실패해도 나머지 알림을 표시하고 각 패널에서 오류를 안내한다.
        await Promise.allSettled([
            mutateAccountBookInvitations((currentData) => currentData, true),
            mutateReceivedFriendRequests((currentData) => currentData, true),
            mutateSentFriendRequests((currentData) => currentData, true),
            chatNotification.refresh(),
            supportNotification.refresh(),
        ]);
    };

    const handleMarkChatAsRead = async (item: ChatNotificationChatItem) => {
        const succeeded = await chatNotification.markChatRoomAsRead(item);

        if (!succeeded) {
            inform(t("chat.markReadFailed"));
        }
    };

    const handleMarkActivityAsRead = async (
        item: ChatNotificationActivityItem,
    ): Promise<boolean> => {
        const succeeded = await chatNotification.markActivityAsRead(item);

        if (!succeeded) {
            inform(t("activity.markReadFailed"));
        }

        return succeeded;
    };

    /** 채팅과 미확인 지원 활동을 읽음으로 기록하고 모든 결과가 성공했는지 반환한다. */
    const handleMarkAllActivitiesAsRead = async (): Promise<boolean> => {
        // 활동 탭의 모든 출처를 각각 저장하고, 한쪽 실패가 다른 결과를 숨기지 않게 한다.
        const results = await Promise.all([
            chatNotification.markAllActivitiesAsRead(),
            supportNotification.unreadCount > 0
                ? supportNotification.markAllAsRead()
                : Promise.resolve(true),
        ]);
        const succeeded = results.every(Boolean);

        if (!succeeded) {
            inform(t("activity.markAllReadFailed"));
        }

        return succeeded;
    };

    /** 가계부 초대를 수락한다. 서버 성공 뒤 캐시에서 해당 ID를 빼고 원격 결과로 새로 확인한다. */
    const handleAcceptInvitation = async (invitationId: number) => {
        if (processingAccountBookInvitationId !== null) {
            return;
        }

        try {
            setProcessingAccountBookInvitationId(invitationId);
            await accountBookInvitationService.acceptInvitation(invitationId);

            await mutateAccountBookInvitations((currentData) => {
                if (!currentData) {
                    return currentData;
                }

                return currentData.filter(
                    (invitation: AccountBookInvitation) =>
                        invitation.id !== invitationId,
                );
            }, false);
            await mutateAccountBookInvitations(
                (currentData) => currentData,
                true,
            );
        } catch (error) {
            console.error(error);
            inform(t("messages.acceptFailed"));
        } finally {
            setProcessingAccountBookInvitationId(null);
        }
    };

    /** 가계부 초대를 거절한다. 실패는 화면에 알리고 요청 종료 시 해당 분류의 작업 잠금을 해제한다. */
    const handleRejectInvitation = async (invitationId: number) => {
        if (processingAccountBookInvitationId !== null) {
            return;
        }

        try {
            setProcessingAccountBookInvitationId(invitationId);
            await accountBookInvitationService.rejectInvitation(invitationId);

            await mutateAccountBookInvitations((currentData) => {
                if (!currentData) {
                    return currentData;
                }

                return currentData.filter(
                    (invitation: AccountBookInvitation) =>
                        invitation.id !== invitationId,
                );
            }, false);
            await mutateAccountBookInvitations(
                (currentData) => currentData,
                true,
            );
        } catch (error) {
            console.error(error);
            inform(t("messages.rejectFailed"));
        } finally {
            setProcessingAccountBookInvitationId(null);
        }
    };

    /** 받은 친구 요청의 수락을 실행하고 성공한 항목만 받은 요청 캐시에서 제거한 뒤 다시 읽는다. */
    const handleAcceptFriendRequest = async (requestId: number) => {
        if (processingFriendRequestId !== null) {
            return;
        }

        try {
            setProcessingFriendRequestId(requestId);
            setProcessingFriendRequestAction("ACCEPT");

            await friendRequestService.acceptFriendRequest(requestId);

            await mutateReceivedFriendRequests((currentData) => {
                if (!currentData) {
                    return currentData;
                }

                return currentData.filter(
                    (request: FriendRequest) => request.id !== requestId,
                );
            }, false);
            await mutateReceivedFriendRequests(
                (currentData) => currentData,
                true,
            );
        } catch (error) {
            console.error(error);
            inform(t("messages.acceptFriendRequestFailed"));
        } finally {
            setProcessingFriendRequestId(null);
            setProcessingFriendRequestAction(null);
        }
    };

    /** 받은 친구 요청을 거절하고 해당 목록을 갱신한다. 처리 중인 작업이 있으면 새 요청을 시작하지 않는다. */
    const handleRejectFriendRequest = async (requestId: number) => {
        if (processingFriendRequestId !== null) {
            return;
        }

        try {
            setProcessingFriendRequestId(requestId);
            setProcessingFriendRequestAction("REJECT");

            await friendRequestService.rejectFriendRequest(requestId);

            await mutateReceivedFriendRequests((currentData) => {
                if (!currentData) {
                    return currentData;
                }

                return currentData.filter(
                    (request: FriendRequest) => request.id !== requestId,
                );
            }, false);
            await mutateReceivedFriendRequests(
                (currentData) => currentData,
                true,
            );
        } catch (error) {
            console.error(error);
            inform(t("messages.rejectFriendRequestFailed"));
        } finally {
            setProcessingFriendRequestId(null);
            setProcessingFriendRequestAction(null);
        }
    };

    /** 사용자가 보낸 친구 요청을 취소하고 보낸 요청 목록만 무효화한다. 실패 시 오류를 표시한다. */
    const handleCancelFriendRequest = async (requestId: number) => {
        if (processingFriendRequestId !== null) {
            return;
        }

        try {
            setProcessingFriendRequestId(requestId);
            setProcessingFriendRequestAction("CANCEL");

            // 저장 성공 뒤에만 보낸 목록에서 제거한다. 실패했을 때는 사용자가 같은 요청을 다시 선택할 수 있다.
            await friendRequestService.cancelFriendRequest(requestId);

            await mutateSentFriendRequests((currentData) => {
                if (!currentData) {
                    return currentData;
                }

                return currentData.filter(
                    (request: FriendRequest) => request.id !== requestId,
                );
            }, false);
            await mutateSentFriendRequests(
                (currentData) => currentData,
                true,
            );
        } catch (error) {
            console.error(error);
            inform(t("messages.cancelFriendRequestFailed"));
        } finally {
            setProcessingFriendRequestId(null);
            setProcessingFriendRequestAction(null);
        }
    };

    return {
        activeTab,
        setActiveTab,

        invitations: accountBookInvitations,
        accountBookInvitations,
        isInvitationLoading: isAccountBookInvitationLoading,
        isInvitationError: isAccountBookInvitationError,
        isAccountBookInvitationLoading,
        isAccountBookInvitationError,
        processingInvitationId: processingAccountBookInvitationId,
        processingAccountBookInvitationId,

        receivedFriendRequests,
        sentFriendRequests,
        isReceivedFriendRequestLoading,
        isReceivedFriendRequestError,
        isSentFriendRequestLoading,
        isSentFriendRequestError,
        processingFriendRequestId,
        processingFriendRequestAction,

        unreadCount,
        tabCounts,
        chatNotificationSummary: chatNotification.summary,
        chatNotificationItems: chatNotification.chatList.items,
        chatActivityItems: chatNotification.activityList.items,
        supportNotification,
        isChatNotificationLoading: chatNotification.isChatListLoading,
        isChatNotificationError: chatNotification.chatListError,
        isChatActivityLoading: chatNotification.isActivityListLoading,
        isChatActivityError: chatNotification.activityListError,
        processingChatRoomId: chatNotification.processingChatRoomId,
        processingActivityId: chatNotification.processingActivityId,
        isProcessingAllActivities:
            chatNotification.isProcessingAllActivities,
        refreshNotifications,
        handleMarkChatAsRead,
        handleMarkActivityAsRead,
        handleMarkAllActivitiesAsRead,

        handleAcceptInvitation,
        handleRejectInvitation,
        handleAcceptFriendRequest,
        handleRejectFriendRequest,
        handleCancelFriendRequest,
    };
}
