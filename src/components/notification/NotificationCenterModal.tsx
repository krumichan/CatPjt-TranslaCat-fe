import { createPortal } from "react-dom";
import { useEffect } from "react";

import NotificationCenterContent from "@/components/notification/NotificationCenterContent";
import NotificationCenterHeader from "@/components/notification/NotificationCenterHeader";
import { useNotificationCenter } from "@/components/notification/useNotificationCenter";

type NotificationCenterModalProps = {
    isOpen: boolean;
    notification: ReturnType<typeof useNotificationCenter>;
    onClose: () => void;
};

/** 브라우저에서 열렸을 때 알림 모달을 표시하고 현재 알림 상태를 탭과 본문에 전달한다. 닫을 때 키 입력과 스크롤 제한을 정리한다. */
export default function NotificationCenterModal({
    isOpen,
    notification,
    onClose,
}: NotificationCenterModalProps) {
    // 서버 렌더링에서는 포털을 만들지 않고, 브라우저의 열린 모달에서만 Escape와 배경 스크롤을 처리한다.
    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                onClose();
            }
        };

        if (isOpen) {
            document.addEventListener("keydown", handleKeyDown);
            document.body.style.overflow = "hidden";
        }

        return () => {
            document.removeEventListener("keydown", handleKeyDown);
            document.body.style.overflow = "";
        };
    }, [isOpen, onClose]);

    if (!isOpen || typeof document === "undefined") {
        return null;
    }

    return createPortal(
        <div
            className="tc-backdrop fixed inset-0 z-1200 flex items-center justify-center bg-slate-900/50 px-4 py-6 backdrop-blur-sm dark:bg-black/60"
            role="presentation"
            onClick={onClose}
        >
            <section
                role="dialog"
                aria-modal="true"
                className="tc-dialog tc-notifications max-h-[min(760px,calc(100vh-48px))] w-full max-w-3xl overflow-hidden rounded-4xl border border-slate-200 bg-white text-slate-950 shadow-2xl dark:border-white/10 dark:bg-slate-950 dark:text-white"
                onMouseDown={(event) => event.stopPropagation()}
                onClick={(event) => event.stopPropagation()}
            >
                <NotificationCenterHeader
                    activeTab={notification.activeTab}
                    tabCounts={notification.tabCounts}
                    onTabChange={notification.setActiveTab}
                    onClose={onClose}
                />

                <div className="max-h-[calc(100vh-260px)] overflow-y-auto border-t border-slate-200 p-5 dark:border-white/10">
                    <NotificationCenterContent
                        activeTab={notification.activeTab}
                        chatNotificationItems={notification.chatNotificationItems}
                        isChatNotificationLoading={notification.isChatNotificationLoading}
                        isChatNotificationError={notification.isChatNotificationError}
                        processingChatRoomId={notification.processingChatRoomId}
                        onMarkChatAsRead={notification.handleMarkChatAsRead}
                        onNavigateChat={onClose}
                        chatActivityItems={notification.chatActivityItems}
                        chatActivityUnreadCount={
                            notification.chatNotificationSummary
                                .unreadActivityCount
                        }
                        isChatActivityLoading={notification.isChatActivityLoading}
                        isChatActivityError={notification.isChatActivityError}
                        processingActivityId={notification.processingActivityId}
                        isProcessingAllActivities={
                            notification.isProcessingAllActivities
                        }
                        onMarkActivityAsRead={
                            notification.handleMarkActivityAsRead
                        }
                        onMarkAllActivitiesAsRead={
                            notification.handleMarkAllActivitiesAsRead
                        }
                        onNavigateActivity={onClose}
                        supportNotification={notification.supportNotification}
                        accountBookInvitations={
                            notification.accountBookInvitations
                        }
                        isAccountBookInvitationLoading={
                            notification.isAccountBookInvitationLoading
                        }
                        isAccountBookInvitationError={
                            notification.isAccountBookInvitationError
                        }
                        processingAccountBookInvitationId={
                            notification.processingAccountBookInvitationId
                        }
                        onAcceptAccountBookInvitation={
                            notification.handleAcceptInvitation
                        }
                        onRejectAccountBookInvitation={
                            notification.handleRejectInvitation
                        }
                        receivedFriendRequests={
                            notification.receivedFriendRequests
                        }
                        sentFriendRequests={notification.sentFriendRequests}
                        isReceivedFriendRequestLoading={
                            notification.isReceivedFriendRequestLoading
                        }
                        isReceivedFriendRequestError={
                            notification.isReceivedFriendRequestError
                        }
                        isSentFriendRequestLoading={
                            notification.isSentFriendRequestLoading
                        }
                        isSentFriendRequestError={
                            notification.isSentFriendRequestError
                        }
                        processingFriendRequestId={
                            notification.processingFriendRequestId
                        }
                        processingFriendRequestAction={
                            notification.processingFriendRequestAction
                        }
                        onAcceptFriendRequest={
                            notification.handleAcceptFriendRequest
                        }
                        onRejectFriendRequest={
                            notification.handleRejectFriendRequest
                        }
                        onCancelFriendRequest={
                            notification.handleCancelFriendRequest
                        }
                    />
                </div>
            </section>
        </div>,
        document.body,
    );
}
