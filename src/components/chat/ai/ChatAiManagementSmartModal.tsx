"use client";

import { useCallback, useRef } from "react";

import { ChatAiManagementModal } from "@/components/chat/ai/ChatAiManagementModal";
import { useChatAiManagement } from "@/hooks/chat/useChatAiManagement";
import { useModalFocusTrap } from "@/hooks/useModalFocusTrap";
import type { ChatRoomType } from "@/types/chat";

interface ChatAiManagementSmartModalProps {
    isOpen: boolean;
    roomId: number;
    roomType: ChatRoomType;
    canManage: boolean;
    onClose: () => void;
}

/** 部屋ごとの管理コントローラーとフォーカスを管理画面へ渡す。削除確認中や保存などの処理中は閉じる通知を保留する。 */
export function ChatAiManagementSmartModal({
    isOpen,
    roomId,
    roomType,
    canManage,
    onClose,
}: ChatAiManagementSmartModalProps) {
    const modalRef = useRef<HTMLElement>(null);
    const controller = useChatAiManagement({
        isOpen,
        roomId,
        canManage,
    });

    // UI と Escape 操作で同じ閉じる条件を使い、ネストした確認や処理を途中で外さない。
    const closeSafely = useCallback(() => {
        if (controller.deleteTarget || controller.isBusy) {
            return;
        }
        onClose();
    }, [controller.deleteTarget, controller.isBusy, onClose]);

    // 閉じる条件を決めた後にフォーカストラップへ渡す。
    useModalFocusTrap(isOpen, modalRef, closeSafely);

    return (
        <ChatAiManagementModal
            isOpen={isOpen}
            roomType={roomType}
            canManage={canManage}
            modalRef={modalRef}
            controller={controller}
            onClose={closeSafely}
        />
    );
}
