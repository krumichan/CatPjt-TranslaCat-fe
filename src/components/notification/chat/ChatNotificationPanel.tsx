import { useTranslations } from "next-intl";

import ChatNotificationItem from "@/components/notification/chat/ChatNotificationItem";
import NotificationEmptyState from "@/components/notification/NotificationEmptyState";
import type { ChatNotificationChatItem } from "@/types/chatNotification";

/** 채팅 알림 목록과 최초 대기·실패·빈 상태를 표시한다. 항목별 읽음·이동을 상위 콜백에 위임한다. */
export default function ChatNotificationPanel({
    items,
    isLoading,
    error,
    processingChatRoomId,
    onMarkRead,
    onNavigate,
}: {
    items: ChatNotificationChatItem[];
    isLoading: boolean;
    error: unknown;
    processingChatRoomId: number | null;
    onMarkRead: (item: ChatNotificationChatItem) => void;
    onNavigate: () => void;
}) {
    const t = useTranslations("Notifications");

    // 이전에 받은 데이터가 있다면 재조회가 진행되거나 실패해도 목록을 유지한다.
    if (isLoading && items.length === 0) {
        return (
            <p className="py-10 text-center text-sm text-slate-500">
                {t("messages.loading")}
            </p>
        );
    }

    if (error && items.length === 0) {
        return (
            <NotificationEmptyState
                title={t("chat.loadFailedTitle")}
                description={t("messages.loadFailed")}
            />
        );
    }

    if (items.length === 0) {
        return (
            <NotificationEmptyState
                title={t("chat.emptyTitle")}
                description={t("chat.emptyDescription")}
            />
        );
    }

    return (
        <div className="space-y-3">
            {items.map((item) => (
                <ChatNotificationItem
                    key={item.roomId}
                    item={item}
                    isMarkingRead={processingChatRoomId === item.roomId}
                    onMarkRead={onMarkRead}
                    onNavigate={onNavigate}
                />
            ))}
        </div>
    );
}
