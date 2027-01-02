"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { RequestList } from "@/components/notification/RequestList";
import FriendListContentSection from "@/components/friends/FriendListContentSection";
import FriendListPageModals from "@/components/friends/FriendListPageModals";
import FriendListToolbar from "@/components/friends/FriendListToolbar";
import { useFriendList } from "@/hooks/friends/useFriendList";
import { useFriendListConfirmActions } from "@/hooks/friends/useFriendListConfirmActions";
import { useFriendListPageModals } from "@/hooks/friends/useFriendListPageModals";
import { useFriendProfilePreview } from "@/hooks/friends/useFriendProfilePreview";

/** 친구 목록과 검색·모달·선택 상태를 연결한다. 프로필과 목록에서 실행하는 채팅·삭제·차단이 같은 목록 상태를 공유하도록 구성한다. */
export default function FriendListWorkspace() {
    // 채팅의 그룹 만들기에서 들어왔을 때만 기존 친구 선택 모드로 시작한다.
    const params = useSearchParams();
    const friendList = useFriendList(params.get("select") === "group");
    const nav = useTranslations("Navigation");
    const [section, setSection] = useState<"list" | "received" | "sent">("list");

    // 목록의 채팅 시작 상태를 프로필에서도 공유해 같은 대상에 중복 요청하지 않도록 한다.
    const profilePreview = useFriendProfilePreview({
        isStartingChat: friendList.isStartingChat,
        startDirectChat: friendList.startDirectChat,
    });

    const modals = useFriendListPageModals();

    // 목록과 모달의 상태를 함께 읽어 확인 대상이 처리 중일 때 닫기와 요청을 제어한다.
    const confirmActions = useFriendListConfirmActions({
        confirmTarget: modals.confirmTarget,
        deletingFriendUserId:
            friendList.deletingFriendUserId,
        blockingFriendUserId:
            friendList.blockingFriendUserId,
        deleteFriend: friendList.deleteFriend,
        blockFriend: friendList.blockFriend,
        openDeleteConfirmModal:
            modals.openDeleteConfirmModal,
        openBlockConfirmModal:
            modals.openBlockConfirmModal,
        closeConfirmModal: modals.closeConfirmModal,
        clearProfilePreview:
            profilePreview.clearProfilePreview,
    });

    return (
        <>
            <nav className="tc-tabs mb-4" aria-label={nav("friendsTab")}>
                <button type="button" aria-pressed={section === "list"} onClick={() => setSection("list")}>{nav("friendsTab")}</button>
                <button type="button" aria-pressed={section === "received"} onClick={() => setSection("received")}>{nav("panel.received")}</button>
                <button type="button" aria-pressed={section === "sent"} onClick={() => setSection("sent")}>{nav("panel.sent")}</button>
                <button type="button" aria-haspopup="dialog" onClick={modals.openFriendSearchModal}>{nav("panel.searchFriend")}</button>
                <button type="button" aria-haspopup="dialog" onClick={modals.openBlockListModal}>{nav("panel.blocked")}</button>
            </nav>
            {section !== "list" && <RequestList key={section} kind={section} />}
            <div className={section === "list" ? "flex w-full flex-col gap-4" : "hidden"}>
                <FriendListToolbar
                    totalCount={
                        friendList.visibleFriends.length
                    }
                    filteredCount={
                        friendList.filteredFriends.length
                    }
                    selectedCount={
                        friendList.selectedFriendUserIds.length
                    }
                    blockedCount={
                        friendList.blockedUserIds.length
                    }
                    searchKeyword={friendList.searchKeyword}
                    isGroupSelectionMode={
                        friendList.isGroupSelectionMode
                    }
                    onSearchChange={
                        friendList.updateSearchKeyword
                    }
                    onClearSearch={
                        friendList.clearSearchKeyword
                    }
                    onOpenFriendSearch={
                        modals.openFriendSearchModal
                    }
                    onOpenBlockList={
                        modals.openBlockListModal
                    }
                    onOpenHelp={modals.openHelpModal}
                    onToggleGroupSelectionMode={
                        friendList.toggleGroupSelectionMode
                    }
                    onClearSelection={
                        friendList.clearFriendSelection
                    }
                    onGoToGroupChatCreate={
                        friendList.goToGroupChatCreate
                    }
                />

                <FriendListContentSection
                    friendList={friendList}
                    onOpenFriendSearch={
                        modals.openFriendSearchModal
                    }
                    onOpenProfilePreview={
                        profilePreview.openProfilePreview
                    }
                    onOpenDeleteConfirmModal={
                        confirmActions.handleOpenDeleteConfirmModal
                    }
                    onOpenBlockConfirmModal={
                        confirmActions.handleOpenBlockConfirmModal
                    }
                />
            </div>

            <FriendListPageModals
                friendList={friendList}
                modals={modals}
                profilePreview={profilePreview}
                confirmActions={confirmActions}
            />
        </>
    );
}
