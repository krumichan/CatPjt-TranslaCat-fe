"use client";

import { useCallback, useRef, useState } from "react";

import { chatAiService } from "@/services/chat/chatAiService";
import type { ChatAiSafeProfile } from "@/types/chat";

export type ChatAiMemberProfileLoadErrorCode = "LOAD_FAILED";

interface UseChatAiMemberProfilePreviewParams {
    roomId: number;
}

/**
 * 指定の部屋で AI の公開プロフィールを読み込み、選択・取得・失敗の状態と再試行を返す。
 * 別のメンバーへ切り替えた場合や閉じた後は、以前の要求結果を表示に反映しない。
 */
export function useChatAiMemberProfilePreview({
    roomId,
}: UseChatAiMemberProfilePreviewParams) {
    const [selectedAiMemberId, setSelectedAiMemberId] =
        useState<number | null>(null);
    const [profile, setProfile] = useState<ChatAiSafeProfile | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [loadErrorCode, setLoadErrorCode] =
        useState<ChatAiMemberProfileLoadErrorCode | null>(null);
    const requestSequenceRef = useRef(0);

    // 選択を切り替えた時点で前の表示を消し、新しい要求だけを反映できる番号を採番する。
    const openProfile = useCallback(
        async (aiMemberId: number) => {
            const requestSequence = ++requestSequenceRef.current;

            setSelectedAiMemberId(aiMemberId);
            setProfile(null);
            setLoadErrorCode(null);
            setIsLoading(true);

            try {
                const nextProfile = await chatAiService.getMemberProfile(
                    roomId,
                    aiMemberId,
                );

                // 待機中に選択が変わった場合は、応答が成功しても現在の画面を更新しない。
                if (requestSequence !== requestSequenceRef.current) {
                    return false;
                }

                setProfile(nextProfile);
                return true;
            } catch (error) {
                console.error("Failed to load chat AI member profile.", error);

                if (requestSequence === requestSequenceRef.current) {
                    setLoadErrorCode("LOAD_FAILED");
                }

                return false;
            } finally {
                if (requestSequence === requestSequenceRef.current) {
                    setIsLoading(false);
                }
            }
        },
        [roomId],
    );

    const retryProfile = useCallback(async () => {
        if (selectedAiMemberId === null) {
            return false;
        }

        return openProfile(selectedAiMemberId);
    }, [openProfile, selectedAiMemberId]);

    // 選択を消す前に世代を進め、閉じた直後に届いた応答を無効にする。
    const closeProfile = useCallback(() => {
        requestSequenceRef.current += 1;
        setSelectedAiMemberId(null);
        setProfile(null);
        setLoadErrorCode(null);
        setIsLoading(false);
    }, []);

    return {
        selectedAiMemberId,
        profile,
        isOpen: selectedAiMemberId !== null,
        isLoading,
        loadErrorCode,
        openProfile,
        retryProfile,
        closeProfile,
    };
}
