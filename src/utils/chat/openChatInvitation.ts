import type { ChatNotificationActivityItem } from "@/types/chatNotification";

export const OPEN_CHAT_INVITATION_CHANGED = "open-chat-invitation-changed";

/** 알림이 오픈 링크 초대라고 표시하는지 확인한다. 지원하는 형식인지는 isOpenLinkInvitation에서 확인한다. */
export function hasOpenLinkInvitationMarker(
    item: ChatNotificationActivityItem,
): boolean {
    const payload = item.payload;
    return (
        item.notificationType === "CHAT_INVITATION" &&
        payload !== null &&
        typeof payload === "object" &&
        payload.invitationKind === "OPEN_LINK"
    );
}

/** 오픈 링크 초대 표시와 현재 지원하는 버전·방 유형이 모두 일치하는지 확인한다. */
export function isOpenLinkInvitation(
    item: ChatNotificationActivityItem,
): boolean {
    const payload = item.payload;

    return (
        hasOpenLinkInvitationMarker(item) &&
        payload !== null &&
        typeof payload === "object" &&
        payload.schemaVersion === 1 &&
        payload.roomType === "OPEN"
    );
}

/** 지원되는 초대에서 이동에 쓸 양의 안전한 방 ID를 반환한다. 없거나 형식이 다르면 null. */
export function getOpenInvitationRoomId(
    item: ChatNotificationActivityItem,
): number | null {
    if (
        !isOpenLinkInvitation(item) ||
        !Number.isSafeInteger(item.roomId) ||
        item.roomId === null ||
        item.roomId <= 0
    ) {
        return null;
    }

    return item.roomId;
}

/** 유효한 오픈 초대에서 공개 표시 필드를 꺼낸다. 빈 문자열과 미지원 알림은 null로 처리한다. */
export function getOpenInvitationPayloadText(
    item: ChatNotificationActivityItem,
    key: "roomName" | "inviterOpenNickname" | "inviterMemberCode",
): string | null {
    if (!isOpenLinkInvitation(item)) {
        return null;
    }

    const value = item.payload[key];
    return typeof value === "string" && value.trim() ? value.trim() : null;
}

/** 브라우저에만 초대 목록 갱신 신호를 보낸다. 서버 렌더링에서는 창에 접근하지 않는다. */
export function announceOpenInvitationChanged(): void {
    if (typeof window !== "undefined") {
        window.dispatchEvent(new Event(OPEN_CHAT_INVITATION_CHANGED));
    }
}
