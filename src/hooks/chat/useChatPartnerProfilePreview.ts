"use client";

import { useCallback, useState } from "react";

import type { DirectPartnerProfile } from "@/types/chat";

interface UseChatPartnerProfilePreviewResult {
    previewPartner: DirectPartnerProfile | null;
    isProfilePreviewOpen: boolean;
    openProfilePreview: (
        partner: DirectPartnerProfile,
    ) => void;
    closeProfilePreview: () => void;
    applyPresence: (publicId: string, online: boolean) => void;
}

/**
 * 呼び出し元が渡した相手プロフィールの表示状態を管理する。オンライン状態の通知は同じ公開 ID のプロフィールだけに反映する。
 */
export function useChatPartnerProfilePreview(): UseChatPartnerProfilePreviewResult {
    const [previewPartner, setPreviewPartner] =
        useState<DirectPartnerProfile | null>(null);

    const openProfilePreview = useCallback(
        (partner: DirectPartnerProfile) => {
            setPreviewPartner(partner);
        },
        [],
    );

    // イベント受信時の最新の選択を参照し、別の相手や閉じたプレビューに反映しない。
    const applyPresence = useCallback((publicId: string, online: boolean) => {
        setPreviewPartner((current) =>
            current?.publicId === publicId ? { ...current, online } : current,
        );
    }, []);

    const closeProfilePreview = useCallback(() => {
        setPreviewPartner(null);
    }, []);

    return {
        previewPartner,
        isProfilePreviewOpen:
            previewPartner !== null,
        openProfilePreview,
        closeProfilePreview,
        applyPresence,
    };
}
