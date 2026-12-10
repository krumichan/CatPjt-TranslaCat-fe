import FriendListItem from "@/components/friends/FriendListItem";
import type { Friend } from "@/types/social";

type FriendListProps = {
    friends: Friend[];
    selectedFriendUserIds: number[];
    isGroupSelectionMode: boolean;
    startingChatFriendUserId: number | null;
    deletingFriendUserId: number | null;
    blockingFriendUserId: number | null;
    isStartingChat: boolean;
    onStartDirectChat: (friendUserId: number) => Promise<boolean>;
    onToggleFriendSelection: (friendUserId: number) => void;
    onOpenProfilePreview: (friend: Friend) => void;
    onOpenDeleteConfirmModal: (friend: Friend) => void;
    onOpenBlockConfirmModal: (friend: Friend) => void;
};

/** 친구 목록을 고유 ID로 렌더링한다. 선택과 개별 작업 상태를 각 카드에 넘기며 사용자 조작은 상위 콜백에 위임한다. */
export default function FriendList({
    friends,
    selectedFriendUserIds,
    isGroupSelectionMode,
    startingChatFriendUserId,
    deletingFriendUserId,
    blockingFriendUserId,
    isStartingChat,
    onStartDirectChat,
    onToggleFriendSelection,
    onOpenProfilePreview,
    onOpenDeleteConfirmModal,
    onOpenBlockConfirmModal,
}: FriendListProps) {
    // 작업 중인 행을 식별하되 중복 요청을 막는 잠금은 모든 행에 같은 상태로 전달한다.
    return (
        <div className="space-y-3">
            {friends.map((friend) => (
                <FriendListItem
                    key={friend.friendUserId}
                    friend={friend}
                    isSelected={selectedFriendUserIds.includes(
                        friend.friendUserId,
                    )}
                    isGroupSelectionMode={isGroupSelectionMode}
                    isStartingChat={
                        isStartingChat &&
                        startingChatFriendUserId ===
                        friend.friendUserId
                    }
                    isDeleting={
                        deletingFriendUserId === friend.friendUserId
                    }
                    isBlocking={
                        blockingFriendUserId === friend.friendUserId
                    }
                    isActionBusy={
                        deletingFriendUserId !== null ||
                        blockingFriendUserId !== null ||
                        startingChatFriendUserId !== null
                    }
                    onStartDirectChat={onStartDirectChat}
                    onToggleFriendSelection={
                        onToggleFriendSelection
                    }
                    onOpenProfilePreview={onOpenProfilePreview}
                    onOpenDeleteConfirmModal={
                        onOpenDeleteConfirmModal
                    }
                    onOpenBlockConfirmModal={
                        onOpenBlockConfirmModal
                    }
                />
            ))}
        </div>
    );
}
