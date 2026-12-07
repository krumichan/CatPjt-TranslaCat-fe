import { ApiResponseError } from "@/services/common/responseParser";
import type {
    SupportInquiryStatus,
    SupportReply,
    SupportTab,
} from "@/types/support";

export const SUPPORT_CATEGORIES = [
    "GENERAL", "ACCOUNT", "TRANSLATION", "LEARNING", "CHAT", "ACCOUNT_BOOK", "OTHER",
] as const;

export function parseSupportTab(value: string | null): SupportTab {
    return value === "notices" || value === "messages" ? value : "inquiries";
}

/** 지원 화면의 URL 값을 안전한 양의 정수 ID로 바꾼다. 없거나 유효 범위를 벗어나면 null이다. */
export function parseSupportId(value: string | null): number | null {
    if (!value || !/^\d+$/.test(value)) {
        return null;
    }

    // 십진 문자열을 먼저 검사해 JS 숫자 변환이 공백·지수 표현을 받아들이지 않게 한다.
    const id = Number(value);

    return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export function parseSupportStatus(value: string | null): SupportInquiryStatus | undefined {
    return value === "WAITING" || value === "ANSWERED" || value === "CLOSED"
        ? value
        : undefined;
}

/** 알려진 지원 API 상태를 표시용 번역 키로 바꾸고 나머지는 공통 요청 오류 키를 반환한다. */
export function supportErrorKey(error: unknown): string {
    if (error instanceof ApiResponseError) {
        if (error.status === 403) {
            return "forbidden";
        }

        if (error.status === 404) {
            return "notFound";
        }

        if (error.status === 409) {
            return "conflict";
        }
    }

    return "requestFailed";
}

export interface SupportReplyNode {
    reply: SupportReply;
    parent: SupportReply | null;
    depth: number;
}

/** 문의 답글을 부모부터 읽을 수 있는 순서로 나열하고 각 행의 부모와 깊이를 반환한다. 부모가 깨진 행도 표시 목록에 남긴다. */
export function buildSupportReplyThread(replies: SupportReply[]): SupportReplyNode[] {
    // 부모 바로 아래에 자식 답글을 배치하되 모바일 들여쓰기는 화면에서 제한한다.
    const byId = new Map(replies.map((reply) => [reply.id, reply]));
    const children = new Map<number | null, SupportReply[]>();

    // 전체 ID를 먼저 모아 입력에서 부모가 답글보다 늦게 와도 같은 부모 관계를 구성한다.
    for (const reply of replies) {
        const parentId = reply.parentId !== null && byId.has(reply.parentId)
            ? reply.parentId
            : null;
        const siblings = children.get(parentId) ?? [];

        siblings.push(reply);
        children.set(parentId, siblings);
    }

    const result: SupportReplyNode[] = [];
    const visited = new Set<number>();
    const stack = [...(children.get(null) ?? [])].reverse().map((reply) => ({ reply, depth: 0 }));

    // 뒤에서 꺼내는 스택에 형제를 역순으로 넣어 깊이 우선 순회에서도 원래 형제 순서를 보존한다.
    while (stack.length > 0) {
        const current = stack.pop()!;

        if (visited.has(current.reply.id)) {
            continue;
        }

        visited.add(current.reply.id);
        result.push({
            ...current,
            parent: byId.get(current.reply.parentId ?? -1) ?? null,
        });

        for (const child of [...(children.get(current.reply.id) ?? [])].reverse()) {
            stack.push({ reply: child, depth: current.depth + 1 });
        }
    }

    // 비정상 부모 참조가 있더라도 답글 자체를 화면에서 누락하지 않는다.
    for (const reply of replies) {
        if (!visited.has(reply.id)) {
            result.push({ reply, parent: null, depth: 0 });
        }
    }

    return result;
}
