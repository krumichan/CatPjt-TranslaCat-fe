import type { ChatMessage } from "@/types/chat";

/** 표시 상태가 생략된 기존 응답은 표시한다. 상태 값이 있으면 VISIBLE일 때만 본문을 허용한다. */
export function chatMessageHidden(message: ChatMessage): boolean {
    return message.contentVisibility !== undefined && message.contentVisibility !== "VISIBLE";
}

/** UI 캐시에 넣을 메시지를 반환한다. 숨김 메시지는 본문·번역·발신자 필드를 비우고 탈퇴 메시지는 프로필을 지운다. */
export function sanitizeChatMessage(message: ChatMessage): ChatMessage {
    // 새 숨김 응답으로 이전 원문·번역·프로필 cache를 대체한다. 알 수 없는 숨김 값도 본문을 표시하지 않는다.
    if (chatMessageHidden(message)) return {
        ...message,
        content: message.contentVisibility === "BLOCKED"
            ? "차단한 사용자의 메시지입니다."
            : "운영 정책에 따라 숨겨진 메시지입니다.",
        translations: [],
        senderUserId: null,
        senderAiMemberId: null,
        sender: null,
        senderName: null,
        senderEmail: null,
        senderProfileImageUrl: null,
    };

    // 숨김 처리 이후에만 탈퇴 표시를 적용한다. 표시 가능한 메시지의 본문은 보존하면서 프로필 링크를 지운다.
    if (message.authorDeleted) return {
        ...message, senderUserId: null, senderName: "탈퇴한 사용자", senderEmail: null, senderProfileImageUrl: null,
        sender: message.sender ? { ...message.sender, nickname: "탈퇴한 사용자", memberCode: "", profileImageUrl: null } : null,
    };
    return message;
}
