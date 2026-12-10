"use client";

import { useCallback } from "react";

import type { FriendConfirmTarget } from "@/hooks/friends/useFriendListPageModals";
import type { Friend } from "@/types/social";

interface UseFriendListConfirmActionsParams {
    confirmTarget: FriendConfirmTarget;
    deletingFriendUserId: number | null;
    blockingFriendUserId: number | null;
    deleteFriend: (friendUserId: number) => Promise<boolean>;
    blockFriend: (friend: Friend) => Promise<boolean>;
    openDeleteConfirmModal: (friend: Friend) => void;
    openBlockConfirmModal: (friend: Friend) => void;
    closeConfirmModal: () => void;
    clearProfilePreview: () => void;
}

/**
 * 選んだ友だちの削除・ブロック確認を開き、呼び出し元の操作を実行する。
 * 処理中の閉じる操作を抑止し、結果が成功のときだけ確認を閉じる。
 */
export function useFriendListConfirmActions({
    confirmTarget,
    deletingFriendUserId,
    blockingFriendUserId,
    deleteFriend,
    blockFriend,
    openDeleteConfirmModal,
    openBlockConfirmModal,
    closeConfirmModal,
    clearProfilePreview,
}: UseFriendListConfirmActionsParams) {
    const isConfirmProcessing =
        deletingFriendUserId !== null ||
        blockingFriendUserId !== null;

    // プレビューを先に閉じ、同じ相手への二つのダイアログが重ならないようにする。
    const handleOpenDeleteConfirmModal = useCallback(
        (friend: Friend) => {
            clearProfilePreview();
            openDeleteConfirmModal(friend);
        },
        [clearProfilePreview, openDeleteConfirmModal],
    );

    const handleOpenBlockConfirmModal = useCallback(
        (friend: Friend) => {
            clearProfilePreview();
            openBlockConfirmModal(friend);
        },
        [clearProfilePreview, openBlockConfirmModal],
    );

    const handleCloseConfirmModal = useCallback(() => {
        if (isConfirmProcessing) {
            return;
        }

        closeConfirmModal();
    }, [closeConfirmModal, isConfirmProcessing]);

    // 対象の操作を確定してから処理を待ち、失敗時は同じ相手で再操作できる状態を保つ。
    const handleConfirmAction = useCallback(async () => {
        if (!confirmTarget) {
            return;
        }

        if (confirmTarget.type === "DELETE") {
            const isDeleted = await deleteFriend(
                confirmTarget.friend.friendUserId,
            );

            if (isDeleted) {
                closeConfirmModal();
            }

            return;
        }

        const isBlocked = await blockFriend(confirmTarget.friend);

        if (isBlocked) {
            closeConfirmModal();
        }
    }, [
        blockFriend,
        closeConfirmModal,
        confirmTarget,
        deleteFriend,
    ]);

    return {
        isConfirmProcessing,
        handleOpenDeleteConfirmModal,
        handleOpenBlockConfirmModal,
        handleCloseConfirmModal,
        handleConfirmAction,
    };
}
