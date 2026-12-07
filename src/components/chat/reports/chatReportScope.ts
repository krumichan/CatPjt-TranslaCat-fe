import { type ReportTarget } from "@/features/chat-reports/model";

/** 신고 계정과 대상을 합쳐 컴포넌트와 제출 보류 상태가 공유할 키를 만든다. */
export function keyFor(owner: string, target: ReportTarget) {
    return `${owner}:${target.roomId}:${target.targetType}:${"messageId" in target ? target.messageId : target.targetOpenChatMemberId ?? target.targetUserId}`;
}
