/** CHAT 서버가 사용하는 UTF-16 길이를 기준으로 한다. */
export const CHAT_MESSAGE_LIMIT = 5000;

/** 전송할 본문을 반환한다. 비어 있거나 한도를 넘는 경우 원문을 자르지 않고 거절한다. */
export function chatMessageBody(content: string): string | null {
    const body = content.trim();
    return body.length > 0 && body.length <= CHAT_MESSAGE_LIMIT ? body : null;
}
