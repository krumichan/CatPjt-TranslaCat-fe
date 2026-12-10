"use client";

import { useCallback, useState } from "react";

import type { Friend } from "@/types/social";

interface UseFriendProfilePreviewParams {
    isStartingChat: boolean;
    startDirectChat: (friendUserId: number) => Promise<boolean>;
}

interface UseFriendProfilePreviewResult {
    previewFriend: Friend | null;
    isProfilePreviewOpen: boolean;
    openProfilePreview: (friend: Friend) => void;
    closeProfilePreview: () => void;
    clearProfilePreview: () => void;
    startDirectChatFromPreview: () => Promise<boolean>;
}

/**
 * 呼び出し元から受け取った友だちをプレビューし、その相手を指定して一対一チャットを開始する。
 * 開始の処理中は通常の閉じる操作を保留する。
 */
export function useFriendProfilePreview({
    isStartingChat,
    startDirectChat,
}: UseFriendProfilePreviewParams): UseFriendProfilePreviewResult {
    const [previewFriend, setPreviewFriend] =
        useState<Friend | null>(null);

    const openProfilePreview = useCallback((friend: Friend) => {
        setPreviewFriend(friend);
    }, []);

    // 部屋作成の結果を待っている間は、対象を保持して通常の閉じる操作を止める。
    const closeProfilePreview = useCallback(() => {
        if (isStartingChat) {
            return;
        }

        setPreviewFriend(null);
    }, [isStartingChat]);

    const clearProfilePreview = useCallback(() => {
        setPreviewFriend(null);
    }, []);

    // プレビュー中の友だちがいなければ、呼び出し元のチャット操作は実行しない。
    const startDirectChatFromPreview = useCallback(async () => {
        if (!previewFriend) {
            return false;
        }

        return startDirectChat(previewFriend.friendUserId);
    }, [previewFriend, startDirectChat]);

    return {
        previewFriend,
        isProfilePreviewOpen: previewFriend !== null,
        openProfilePreview,
        closeProfilePreview,
        clearProfilePreview,
        startDirectChatFromPreview,
    };
}
