"use client";

import { useCallback, useState } from "react";

import { useRouter } from "@/navigation";
import { friendChatService } from "@/services/chat/friendChatService";
import {
    getFriendDirectChatRoomId,
    toFriendDirectChatStartErrorCode,
    type FriendDirectChatStartErrorCode,
} from "@/services/chat/friendDirectChatHelper";
import { getApiErrorCode } from "@/services/common/responseParser";
import { friendRequestService } from "@/services/friend/friendRequestService";
import { userBlockService } from "@/services/block/userBlockService";
import { userSearchService } from "@/services/user/userSearchService";
import type {
    UserSearchFriendStatus,
    UserSearchResult,
} from "@/types/social";

export type UserSearchErrorCode =
    | "PUBLIC_ID_REQUIRED"
    | "NOT_FOUND"
    | "SEARCH_FAILED";

export type UserSearchActionErrorCode =
    | "SEND_REQUEST_FAILED"
    | "REQUEST_ALREADY_PENDING"
    | "ALREADY_FRIEND"
    | "BLOCKED"
    | "SELF"
    | "TARGET_NOT_FOUND"
    | FriendDirectChatStartErrorCode
    | "BLOCK_USER_FAILED";

export type UserSearchActionSuccessCode =
    | "REQUEST_SENT"
    | "USER_BLOCKED";

interface UsePublicIdUserSearchResult {
    publicId: string;
    result: UserSearchResult | null;
    isSearching: boolean;
    isSendingRequest: boolean;
    isStartingChat: boolean;
    isBlockingUser: boolean;
    hasSearched: boolean;
    searchErrorCode: UserSearchErrorCode | null;
    actionErrorCode: UserSearchActionErrorCode | null;
    actionSuccessCode: UserSearchActionSuccessCode | null;
    updatePublicId: (value: string) => void;
    search: () => Promise<boolean>;
    sendFriendRequest: () => Promise<boolean>;
    startDirectChat: () => Promise<boolean>;
    blockUser: () => Promise<boolean>;
    clearResult: () => void;
}

// 공개 ID 검색 오류를 폼에서 사용하는 코드로 매핑하고 알 수 없는 오류는 일반 실패로 표시한다.
function toSearchErrorCode(error: unknown): UserSearchErrorCode {
    const errorCode = getApiErrorCode(error);

    if (errorCode === "PUBLIC_ID_NOT_FOUND") {
        return "NOT_FOUND";
    }

    if (errorCode === "PUBLIC_ID_REQUIRED") {
        return "PUBLIC_ID_REQUIRED";
    }

    return "SEARCH_FAILED";
}

// 친구 요청 실패의 서버 상태를 호출자가 번역해 표시할 수 있는 액션 코드로 좁힌다.
function toFriendRequestActionErrorCode(
    error: unknown,
): UserSearchActionErrorCode {
    const errorCode = getApiErrorCode(error);

    if (errorCode === "FRIEND_REQUEST_ALREADY_PENDING") {
        return "REQUEST_ALREADY_PENDING";
    }

    if (errorCode === "FRIEND_ALREADY_EXISTS") {
        return "ALREADY_FRIEND";
    }

    if (errorCode === "USER_BLOCKED_BETWEEN") {
        return "BLOCKED";
    }

    if (errorCode === "FRIEND_REQUEST_SELF_NOT_ALLOWED") {
        return "SELF";
    }

    if (
        errorCode === "PUBLIC_ID_NOT_FOUND" ||
        errorCode === "USER_NOT_FOUND"
    ) {
        return "TARGET_NOT_FOUND";
    }

    return "SEND_REQUEST_FAILED";
}

// 거절 사유로 친구 관계를 확정할 수 있는 경우에만 검색 결과의 새 관계 상태를 반환한다.
function toFriendStatusByActionError(
    actionErrorCode: UserSearchActionErrorCode,
): UserSearchFriendStatus | null {
    if (actionErrorCode === "REQUEST_ALREADY_PENDING") {
        return "REQUEST_SENT";
    }

    if (actionErrorCode === "ALREADY_FRIEND") {
        return "FRIEND";
    }

    if (actionErrorCode === "BLOCKED") {
        return "BLOCKED";
    }

    if (actionErrorCode === "SELF") {
        return "SELF";
    }

    return null;
}

/** 공개 ID 검색 결과와 친구 요청·대화 시작·차단 작업을 화면 상태에 연결한다. 작업 함수는 성공 여부를 반환한다. */
export function usePublicIdUserSearch(): UsePublicIdUserSearchResult {
    const router = useRouter();

    const [publicId, setPublicId] = useState("");
    const [result, setResult] = useState<UserSearchResult | null>(null);
    const [isSearching, setIsSearching] = useState(false);
    const [isSendingRequest, setIsSendingRequest] = useState(false);
    const [isStartingChat, setIsStartingChat] = useState(false);
    const [isBlockingUser, setIsBlockingUser] = useState(false);
    const [hasSearched, setHasSearched] = useState(false);
    const [searchErrorCode, setSearchErrorCode] =
        useState<UserSearchErrorCode | null>(null);
    const [actionErrorCode, setActionErrorCode] =
        useState<UserSearchActionErrorCode | null>(null);
    const [actionSuccessCode, setActionSuccessCode] =
        useState<UserSearchActionSuccessCode | null>(null);

    const updatePublicId = useCallback((value: string) => {
        setPublicId(value);
        setSearchErrorCode(null);
        setActionErrorCode(null);
        setActionSuccessCode(null);
    }, []);

    const clearResult = useCallback(() => {
        setResult(null);
        setHasSearched(false);
        setSearchErrorCode(null);
        setActionErrorCode(null);
        setActionSuccessCode(null);
    }, []);

    // 공백 입력은 서버로 보내지 않고 필드 오류로 처리한다. 유효한 검색이 시작될 때 이전 작업 안내를 정리한다.
    const search = useCallback(async () => {
        const trimmedPublicId = publicId.trim();

        setHasSearched(true);
        setActionErrorCode(null);
        setActionSuccessCode(null);

        if (!trimmedPublicId) {
            setResult(null);
            setSearchErrorCode("PUBLIC_ID_REQUIRED");
            return false;
        }

        setIsSearching(true);
        setSearchErrorCode(null);

        try {
            const searchedUser =
                await userSearchService.searchByPublicId(trimmedPublicId);

            setResult(searchedUser);
            return true;
        } catch (error) {
            console.error("Failed to search user by publicId.", error);
            setResult(null);
            setSearchErrorCode(toSearchErrorCode(error));
            return false;
        } finally {
            setIsSearching(false);
        }
    }, [publicId]);


    // 친구 요청 실패도 서버가 이미 확정한 관계라면 검색 결과를 그 상태에 맞춰 보정한다.
    const sendFriendRequest = useCallback(async () => {
        if (!result || isSendingRequest) {
            return false;
        }

        setIsSendingRequest(true);
        setActionErrorCode(null);
        setActionSuccessCode(null);

        try {
            await friendRequestService.sendFriendRequest({
                receiverPublicId: result.publicId,
            });

            setResult({
                ...result,
                friendStatus: "REQUEST_SENT",
            });
            setActionSuccessCode("REQUEST_SENT");
            return true;
        } catch (error) {
            console.error("Failed to send friend request.", error);

            const nextActionErrorCode =
                toFriendRequestActionErrorCode(error);
            const nextFriendStatus =
                toFriendStatusByActionError(nextActionErrorCode);

            if (nextFriendStatus) {
                setResult({
                    ...result,
                    friendStatus: nextFriendStatus,
                });
            }

            setActionErrorCode(nextActionErrorCode);
            return false;
        } finally {
            setIsSendingRequest(false);
        }
    }, [isSendingRequest, result]);

    const startDirectChat = useCallback(async () => {
        if (!result || isStartingChat) {
            return false;
        }

        setIsStartingChat(true);
        setActionErrorCode(null);
        setActionSuccessCode(null);

        try {
            const room = await friendChatService.createOrGetDirectRoom(
                result.userId,
            );
            const roomId = getFriendDirectChatRoomId(room);

            // 생성 또는 조회 응답의 방 ID를 검증한 후에만 대화 화면으로 이동한다.
            router.push(`/chat/rooms/${roomId}`);
            return true;
        } catch (error) {
            console.error("Failed to start friend direct chat.", error);
            setActionErrorCode(toFriendDirectChatStartErrorCode(error));
            return false;
        } finally {
            setIsStartingChat(false);
        }
    }, [isStartingChat, result, router]);


    // 검색 결과에서 아직 차단되지 않은 다른 계정을 확인한 상태에서만 차단 요청을 시작한다.
    const blockUser = useCallback(async () => {
        if (
            !result ||
            isBlockingUser ||
            result.friendStatus === "SELF" ||
            result.friendStatus === "BLOCKED"
        ) {
            return false;
        }

        setIsBlockingUser(true);
        setActionErrorCode(null);
        setActionSuccessCode(null);

        try {
            await userBlockService.blockUser({
                blockedPublicId: result.publicId,
            });

            setResult({
                ...result,
                friendStatus: "BLOCKED",
            });
            setActionSuccessCode("USER_BLOCKED");
            return true;
        } catch (error) {
            console.error("Failed to block user.", error);
            setActionErrorCode("BLOCK_USER_FAILED");
            return false;
        } finally {
            setIsBlockingUser(false);
        }
    }, [isBlockingUser, result]);

    return {
        publicId,
        result,
        isSearching,
        isSendingRequest,
        isStartingChat,
        isBlockingUser,
        hasSearched,
        searchErrorCode,
        actionErrorCode,
        actionSuccessCode,
        updatePublicId,
        search,
        sendFriendRequest,
        startDirectChat,
        blockUser,
        clearResult,
    };
}
