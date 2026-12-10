"use client";

import { getApiErrorCode } from "@/services/common/responseParser";
import type { FriendDirectChatRoomResponse } from "@/types/social";

export type FriendDirectChatStartErrorCode =
    | "START_CHAT_FAILED"
    | "START_CHAT_BLOCKED"
    | "START_CHAT_RELATION_REQUIRED"
    | "START_CHAT_SELF_NOT_ALLOWED"
    | "START_CHAT_INVALID_RESPONSE";

type FriendDirectChatRoomResponseWithLegacyId =
    FriendDirectChatRoomResponse & {
        /**
         * #26 이슈 본문에는 chatRoomId 기준 이동이 기재되어 있다.
         * 현재 BE ChatRoomResponseDto는 id를 반환하지만, 응답 구조가 바뀌어도
         * FE 이동 처리가 깨지지 않도록 chatRoomId도 허용한다.
         */
        chatRoomId?: number | null;
    };

export class FriendDirectChatInvalidResponseError extends Error {
    constructor() {
        super("Friend direct chat room response does not contain a valid room id.");
        this.name = "FriendDirectChatInvalidResponseError";
    }
}

/** 新しい応答の部屋 ID を優先し、旧応答の id に対応する。有効な正の安全整数を得られなければ例外を投げる。 */
export function getFriendDirectChatRoomId(
    room: FriendDirectChatRoomResponseWithLegacyId,
): number {
    const roomId =
        typeof room.chatRoomId === "number" ? room.chatRoomId : room.id;

    if (!Number.isSafeInteger(roomId) || roomId <= 0) {
        throw new FriendDirectChatInvalidResponseError();
    }

    return roomId;
}

/** 友だちとのチャット作成エラーを画面で扱えるコードに変換する。不正応答、ブロックと通常失敗を区別する。 */
export function toFriendDirectChatStartErrorCode(
    error: unknown,
): FriendDirectChatStartErrorCode {
    if (error instanceof FriendDirectChatInvalidResponseError) {
        return "START_CHAT_INVALID_RESPONSE";
    }


    // 応答構造の異常を先に扱い、API が返した業務エラーのコードとは混ぜない。
    const errorCode = getApiErrorCode(error);

    if (errorCode === "USER_BLOCKED_BETWEEN") {
        return "START_CHAT_BLOCKED";
    }

    if (errorCode === "FRIEND_RELATION_REQUIRED") {
        return "START_CHAT_RELATION_REQUIRED";
    }

    if (errorCode === "FRIEND_CHAT_SELF_NOT_ALLOWED") {
        return "START_CHAT_SELF_NOT_ALLOWED";
    }

    return "START_CHAT_FAILED";
}
