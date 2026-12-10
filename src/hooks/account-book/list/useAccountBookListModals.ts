import { useState } from "react";
import { AccountBook } from "@/types/accountBook";

/** 家計簿一覧の作成・編集・削除確認・メンバー管理の表示状態を返す。各対象は対応する閉じる操作で消す。 */
export function useAccountBookListModals() {
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [editingAccountBook, setEditingAccountBook] =
        useState<AccountBook | null>(null);
    const [deleteTargetAccountBook, setDeleteTargetAccountBook] =
        useState<AccountBook | null>(null);
    const [memberTargetAccountBook, setMemberTargetAccountBook] =
        useState<AccountBook | null>(null);

    return {
        isCreateModalOpen,
        openCreateModal: () => setIsCreateModalOpen(true),
        closeCreateModal: () => setIsCreateModalOpen(false),

        editingAccountBook,
        openEditModal: setEditingAccountBook,
        closeEditModal: () => setEditingAccountBook(null),

        deleteTargetAccountBook,
        openDeleteConfirm: setDeleteTargetAccountBook,
        closeDeleteConfirm: () => setDeleteTargetAccountBook(null),

        memberTargetAccountBook,
        openMemberModal: setMemberTargetAccountBook,
        closeMemberModal: () => setMemberTargetAccountBook(null),
    };
}
