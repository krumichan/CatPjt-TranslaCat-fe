"use client";

import { useCallback, useEffect, useState } from "react";

import type { FriendGroupChatCreateErrorCode } from "@/constants/friends/friendGroupChatCreate";
import { useRouter } from "@/navigation";
import { friendChatService } from "@/services/chat/friendChatService";
import { friendService } from "@/services/friend/friendService";
import { userBlockService } from "@/services/block/userBlockService";
import type { Friend } from "@/types/social";

export const GROUP_SELECTED_MEMBER_IDS_STORAGE_KEY =
    "translacat.friend-group.selected-member-user-ids";

interface UseFriendGroupChatCreateResult {
    name: string;
    description: string;
    selectedFriends: Friend[];
    candidates: Friend[];
    toggleCandidate: (friend: Friend) => void;
    isLoading: boolean;
    isCreating: boolean;
    errorCode: FriendGroupChatCreateErrorCode | null;
    updateName: (value: string) => void;
    updateDescription: (value: string) => void;
    removeFriend: (friendUserId: number) => void;
    reload: () => Promise<void>;
    createGroup: () => Promise<boolean>;
    backToFriendList: () => void;
}

/**
 * セッションに保存した選択を正の整数 ID の重複しない配列にする。未設定や壊れた JSON では空配列を返す。
 */
function parseSelectedFriendUserIds(value: string | null): number[] {
    if (!value) {
        return [];
    }

    try {
        const parsed = JSON.parse(value) as unknown;

        if (!Array.isArray(parsed)) {
            return [];
        }

        // 保存値は画面から書き換えられるため、有効な ID だけを一意にして返す。
        return Array.from(
            new Set(
                parsed.filter(
                    (item): item is number =>
                        typeof item === "number" &&
                        Number.isInteger(item) &&
                        item > 0,
                ),
            ),
        );
    } catch {
        return [];
    }
}

/**
 * 友だち一覧から引き継いだ選択でグループ作成フォームを管理する。
 * 一覧からの遷移では保存した選択を検証し、チャット内では同じ検証済み候補をその場で選ぶ。
 */
export function useFriendGroupChatCreate(inline = false): UseFriendGroupChatCreateResult {
    const router = useRouter();

    const [name, setName] = useState("");
    const [description, setDescription] = useState("");
    const [selectedFriends, setSelectedFriends] = useState<Friend[]>([]);
    const [candidates, setCandidates] = useState<Friend[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isCreating, setIsCreating] = useState(false);
    const [errorCode, setErrorCode] =
        useState<FriendGroupChatCreateErrorCode | null>(null);

    // 直接選択では全候補を読み込み、従来の引き継ぎでは保存済み ID だけを照合する。
    const loadSelectedFriends = useCallback(async () => {
        setIsLoading(true);
        setErrorCode(null);

        const selectedFriendUserIds = inline ? [] : parseSelectedFriendUserIds(
            window.sessionStorage.getItem(
                GROUP_SELECTED_MEMBER_IDS_STORAGE_KEY,
            ),
        );

        if (!inline && selectedFriendUserIds.length === 0) {
            setSelectedFriends([]);
            setErrorCode("SELECTION_REQUIRED");
            setIsLoading(false);
            return;
        }

        try {
            const [friends, blocks] = await Promise.all([
                friendService.getFriends(),
                userBlockService.getBlocks(),
            ]);

            const selectedIdSet = new Set(selectedFriendUserIds);
            const blockedIdSet = new Set(
                blocks.map((block) => block.blockedUserId),
            );

            // チャット内の選択は別画面で保留中の入力を変更しない。
            if (inline) {
                setCandidates(friends.filter((friend) => !blockedIdSet.has(friend.friendUserId)));
                return;
            }

            const validSelectedFriends = friends.filter(
                (friend) =>
                    selectedIdSet.has(friend.friendUserId) &&
                    !blockedIdSet.has(friend.friendUserId),
            );

            // 一覧・ブロックの両方が揃ってから表示と保存済み選択を更新する。
            setSelectedFriends(validSelectedFriends);

            const validIdSet = new Set(
                validSelectedFriends.map((friend) => friend.friendUserId),
            );
            const selectionWasAdjusted = selectedFriendUserIds.some(
                (friendUserId) => !validIdSet.has(friendUserId),
            );

            if (validSelectedFriends.length === 0) {
                setErrorCode("SELECTION_REQUIRED");
                return;
            }

            window.sessionStorage.setItem(
                GROUP_SELECTED_MEMBER_IDS_STORAGE_KEY,
                JSON.stringify(
                    validSelectedFriends.map(
                        (friend) => friend.friendUserId,
                    ),
                ),
            );

            setErrorCode(
                selectionWasAdjusted ? "SELECTION_ADJUSTED" : null,
            );
        } catch (error) {
            console.error(
                "Failed to load selected friends for group chat.",
                error,
            );
            setSelectedFriends([]);
            setErrorCode("LOAD_FAILED");
        } finally {
            setIsLoading(false);
        }
    }, [inline]);

    // 実際に読み込んだ候補だけを追加し、送信中の変更を禁止する。
    const toggleCandidate = useCallback((friend: Friend) => {
        if (!inline || isCreating || !candidates.includes(friend)) return;
        setSelectedFriends((current) => current.some((item) => item.friendUserId === friend.friendUserId)
            ? current.filter((item) => item.friendUserId !== friend.friendUserId)
            : [...current, friend]);
        setErrorCode(null);
    }, [inline, isCreating, candidates]);

    useEffect(() => {
        void loadSelectedFriends();
    }, [loadSelectedFriends]);

    const updateName = useCallback((value: string) => {
        setName(value);
        setErrorCode((current) =>
            current === "NAME_REQUIRED" || current === "CREATE_FAILED"
                ? null
                : current,
        );
    }, []);

    const updateDescription = useCallback((value: string) => {
        setDescription(value);
        setErrorCode((current) =>
            current === "CREATE_FAILED" ? null : current,
        );
    }, []);

    const removeFriend = useCallback(
        (friendUserId: number) => {
            if (isCreating) {
                return;
            }

            setSelectedFriends((current) => {
                const next = current.filter(
                    (friend) => friend.friendUserId !== friendUserId,
                );

                window.sessionStorage.setItem(
                    GROUP_SELECTED_MEMBER_IDS_STORAGE_KEY,
                    JSON.stringify(
                        next.map((friend) => friend.friendUserId),
                    ),
                );

                if (next.length === 0) {
                    setErrorCode("SELECTION_REQUIRED");
                } else {
                    setErrorCode((currentError) =>
                        currentError === "SELECTION_REQUIRED" ||
                            currentError === "SELECTION_ADJUSTED"
                            ? null
                            : currentError,
                    );
                }

                return next;
            });
        },
        [isCreating],
    );

    // 作成中の重複を防ぎ、名前とサーバーに送る選択を確認してからリクエストする。
    const createGroup = useCallback(async () => {
        if (isCreating) {
            return false;
        }

        const trimmedName = name.trim();
        const trimmedDescription = description.trim();

        if (!trimmedName) {
            setErrorCode("NAME_REQUIRED");
            return false;
        }

        if (selectedFriends.length === 0) {
            setErrorCode("SELECTION_REQUIRED");
            return false;
        }

        setIsCreating(true);
        setErrorCode(null);

        try {
            const room = await friendChatService.createGroupRoom({
                name: trimmedName,
                description: trimmedDescription || undefined,
                memberUserIds: selectedFriends.map(
                    (friend) => friend.friendUserId,
                ),
            });

            // 部屋が作成されてから入力の引き継ぎを消し、失敗時には再試行できるようにする。
            if (!inline) window.sessionStorage.removeItem(GROUP_SELECTED_MEMBER_IDS_STORAGE_KEY);
            router.replace(`/chat/rooms/${room.id}`);
            return true;
        } catch (error) {
            console.error("Failed to create friend group chat room.", error);
            setErrorCode("CREATE_FAILED");
            return false;
        } finally {
            setIsCreating(false);
        }
    }, [description, inline, isCreating, name, router, selectedFriends]);

    const backToFriendList = useCallback(() => {
        router.push("/friends");
    }, [router]);

    return {
        name,
        description,
        selectedFriends,
        candidates,
        toggleCandidate,
        isLoading,
        isCreating,
        errorCode,
        updateName,
        updateDescription,
        removeFriend,
        reload: loadSelectedFriends,
        createGroup,
        backToFriendList,
    };
}
