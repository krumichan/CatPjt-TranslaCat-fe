import type {
    ChatRoomMemberRole,
    OpenChatMemberProfile,
} from "@/types/chat";

export type OpenChatModerationAction =
    | "ASSIGN_ADMIN"
    | "REVOKE_ADMIN"
    | "BAN";

/** 현재 화면에서 대상에게 표시할 운영 동작을 반환한다. 실제 요청의 권한과 대상을 서버에서 다시 검사한다. */
export function getOpenChatModerationActions({
    actorRole,
    actorOpenChatMemberId,
    target,
}: {
    actorRole: ChatRoomMemberRole | null | undefined;
    actorOpenChatMemberId: number | null | undefined;
    target: OpenChatMemberProfile;
}): OpenChatModerationAction[] {
    // 역할 판정보다 먼저 활성 대상과 본인 여부를 확인한다. 자신이나 이미 비활성화된 멤버에게는 동작을 노출하지 않는다.
    if (
        !target.active ||
        actorOpenChatMemberId == null ||
        actorOpenChatMemberId === target.openChatMemberId
    ) {
        return [];
    }

    // 방장은 대상 역할에 따라 관리 권한을 변경할 수 있다. 관리자는 일반 멤버를 내보내는 동작만 받는다.
    const actions: OpenChatModerationAction[] = [];

    if (actorRole === "OWNER") {
        if (target.role === "MEMBER") {
            actions.push("ASSIGN_ADMIN", "BAN");
        } else if (target.role === "ADMIN") {
            actions.push("REVOKE_ADMIN", "BAN");
        }
        return actions;
    }

    if (actorRole === "ADMIN" && target.role === "MEMBER") {
        actions.push("BAN");
    }

    return actions;
}

/** 방장과 관리자만 화면의 운영 도구를 사용할 역할로 간주한다. */
export function isOpenChatModerator(
    role: ChatRoomMemberRole | null | undefined,
): boolean {
    return role === "OWNER" || role === "ADMIN";
}
