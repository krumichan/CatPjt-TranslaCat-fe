"use client";

import {
    useCallback,
    useRef,
    useState,
} from "react";

import { getApiErrorCode } from "@/services/common/responseParser";
import { chatRoomMemberService } from "@/services/chat/chatRoomMemberService";
import { friendRequestService } from "@/services/friend/friendRequestService";
import type { ChatRoomMemberProfile } from "@/types/chat";
import type { FriendRelationStatus } from "@/types/friendship";

export type ChatMemberProfileLoadErrorCode =
    | "LOAD_FAILED";

export type ChatMemberFriendRequestErrorCode =
    | "SEND_REQUEST_FAILED"
    | "TARGET_NOT_FOUND";

interface UseChatMemberProfilePreviewParams {
    roomId: number;
}

interface UseChatMemberProfilePreviewResult {
    selectedUserId: number | null;
    profile: ChatRoomMemberProfile | null;
    isOpen: boolean;
    isLoading: boolean;
    isSendingFriendRequest: boolean;
    loadErrorCode: ChatMemberProfileLoadErrorCode | null;
    friendRequestErrorCode:
    | ChatMemberFriendRequestErrorCode
    | null;
    openProfile: (userId: number) => Promise<boolean>;
    retryProfile: () => Promise<boolean>;
    closeProfile: () => void;
    sendFriendRequest: () => Promise<boolean>;
    applyPresence: (userId: number, online: boolean) => void;
}

// 서버가 알려 준 이미 성립한 관계 상태를 프로필 값으로 바꾼다. 관계를 확정할 수 없는 오류는 null이다.
function toFriendStatusByApiError(
    error: unknown,
): FriendRelationStatus | null {
    const errorCode = getApiErrorCode(error);

    if (errorCode === "FRIEND_REQUEST_ALREADY_PENDING") {
        return "REQUEST_SENT";
    }

    if (errorCode === "FRIEND_ALREADY_EXISTS") {
        return "FRIEND";
    }

    if (errorCode === "USER_BLOCKED_BETWEEN") {
        return "BLOCKED";
    }

    if (errorCode === "FRIEND_REQUEST_SELF_NOT_ALLOWED") {
        return "SELF";
    }

    return null;
}

// 공개 ID나 회원이 사라진 경우를 별도 표시하고 그 외 요청 실패는 공통 메시지로 보낸다.
function toFriendRequestErrorCode(
    error: unknown,
): ChatMemberFriendRequestErrorCode {
    const errorCode = getApiErrorCode(error);

    if (
        errorCode === "PUBLIC_ID_NOT_FOUND" ||
        errorCode === "USER_NOT_FOUND"
    ) {
        return "TARGET_NOT_FOUND";
    }

    return "SEND_REQUEST_FAILED";
}

/** 지정 방의 참여자 프로필과 친구 요청 상태를 관리한다.
 * 늦은 프로필 응답으로 사용자가 바꾼 대상이나 새 접속 상태를 덮지 않는다.
 */
export function useChatMemberProfilePreview({
    roomId,
}: UseChatMemberProfilePreviewParams): UseChatMemberProfilePreviewResult {
    const [selectedUserId, setSelectedUserId] =
        useState<number | null>(null);
    const [profile, setProfile] =
        useState<ChatRoomMemberProfile | null>(null);
    const [isLoading, setIsLoading] =
        useState(false);
    const [
        isSendingFriendRequest,
        setIsSendingFriendRequest,
    ] = useState(false);
    const [loadErrorCode, setLoadErrorCode] =
        useState<ChatMemberProfileLoadErrorCode | null>(
            null,
        );
    const [
        friendRequestErrorCode,
        setFriendRequestErrorCode,
    ] =
        useState<ChatMemberFriendRequestErrorCode | null>(
            null,
        );

    // 프로필 조회와 친구 요청을 별도로 추적해 늦게 도착한 응답을 현재 UI에 반영할지 결정한다.
    const profileRequestSequence = useRef(0);
    const friendRequestSequence = useRef(0);
    const presencePatchVersionByUserIdRef = useRef(new Map<number, number>());
    const latestPresenceByUserIdRef = useRef(new Map<number, boolean>());

    // 새 사용자 조회 전 이전 미리보기와 오류를 지운다. 현재 요청이 실제 프로필을 열었을 때만 true다.
    const openProfile = useCallback(
        async (userId: number) => {
            const requestSequence =
                ++profileRequestSequence.current;
            const presencePatchVersionAtRequest =
                presencePatchVersionByUserIdRef.current.get(userId) ?? 0;

            setSelectedUserId(userId);
            setProfile(null);
            setLoadErrorCode(null);
            setFriendRequestErrorCode(null);
            setIsLoading(true);

            try {
                const nextProfile =
                    await chatRoomMemberService.getMemberProfile(
                        roomId,
                        userId,
                    );

                if (
                    requestSequence !==
                    profileRequestSequence.current
                ) {
                    return false;
                }

                // 조회 이후 받은 접속 이벤트가 있으면 새 프로필의 접속 상태만 그 이벤트로 보정한다.
                const latestPresencePatchVersion =
                    presencePatchVersionByUserIdRef.current.get(userId) ?? 0;
                const latestOnline =
                    latestPresenceByUserIdRef.current.get(userId);

                setProfile(
                    latestPresencePatchVersion >
                        presencePatchVersionAtRequest &&
                        latestOnline !== undefined
                        ? { ...nextProfile, online: latestOnline }
                        : nextProfile,
                );
                return true;
            } catch (error) {
                console.error(
                    "Failed to load chat room member profile.",
                    error,
                );

                if (
                    requestSequence ===
                    profileRequestSequence.current
                ) {
                    setLoadErrorCode("LOAD_FAILED");
                }

                return false;
            } finally {
                if (
                    requestSequence ===
                    profileRequestSequence.current
                ) {
                    setIsLoading(false);
                }
            }
        },
        [roomId],
    );

    const retryProfile = useCallback(async () => {
        if (selectedUserId === null) {
            return false;
        }

        return openProfile(selectedUserId);
    }, [openProfile, selectedUserId]);

    const applyPresence = useCallback((userId: number, online: boolean) => {
        const previousVersion =
            presencePatchVersionByUserIdRef.current.get(userId) ?? 0;
        presencePatchVersionByUserIdRef.current.set(
            userId,
            previousVersion + 1,
        );
        latestPresenceByUserIdRef.current.set(userId, online);

        setProfile((current) =>
            current?.userId === userId ? { ...current, online } : current,
        );
    }, []);

    // 닫을 때 두 요청 종류를 먼저 무효화해 늦은 응답이 패널을 다시 채우지 않게 한다.
    const closeProfile = useCallback(() => {
        profileRequestSequence.current += 1;
        friendRequestSequence.current += 1;

        setSelectedUserId(null);
        setProfile(null);
        setIsLoading(false);
        setIsSendingFriendRequest(false);
        setLoadErrorCode(null);
        setFriendRequestErrorCode(null);
    }, []);

    // 친구 관계가 없는 현재 사용자에게만 공개 ID로 요청한다. 같은 대상의 결과만 카드에 반영한다.
    const sendFriendRequest = useCallback(async () => {
        if (
            !profile ||
            profile.friendStatus !== "NONE" ||
            isSendingFriendRequest
        ) {
            return false;
        }

        const targetUserId = profile.userId;
        const requestSequence =
            ++friendRequestSequence.current;

        setIsSendingFriendRequest(true);
        setFriendRequestErrorCode(null);

        try {
            await friendRequestService.sendFriendRequest({
                receiverPublicId: profile.publicId,
            });

            if (
                requestSequence !==
                friendRequestSequence.current
            ) {
                return false;
            }

            setProfile((current) =>
                current?.userId === targetUserId
                    ? {
                        ...current,
                        friendStatus: "REQUEST_SENT",
                    }
                    : current,
            );

            return true;
        } catch (error) {
            console.error(
                "Failed to send friend request from chat member profile.",
                error,
            );

            if (
                requestSequence !==
                friendRequestSequence.current
            ) {
                return false;
            }

            // 이미 친구이거나 요청된 관계는 실제 서버 상태로 보정하고, 상태를 알 수 없으면 전송 오류를 표시한다.
            const nextStatus =
                toFriendStatusByApiError(error);

            if (nextStatus) {
                setProfile((current) =>
                    current?.userId === targetUserId
                        ? {
                            ...current,
                            friendStatus: nextStatus,
                        }
                        : current,
                );
                setFriendRequestErrorCode(null);
                return false;
            }

            setFriendRequestErrorCode(
                toFriendRequestErrorCode(error),
            );
            return false;
        } finally {
            if (
                requestSequence ===
                friendRequestSequence.current
            ) {
                setIsSendingFriendRequest(false);
            }
        }
    }, [isSendingFriendRequest, profile]);

    return {
        selectedUserId,
        profile,
        isOpen: selectedUserId !== null,
        isLoading,
        isSendingFriendRequest,
        loadErrorCode,
        friendRequestErrorCode,
        openProfile,
        retryProfile,
        closeProfile,
        sendFriendRequest,
        applyPresence,
    };
}
