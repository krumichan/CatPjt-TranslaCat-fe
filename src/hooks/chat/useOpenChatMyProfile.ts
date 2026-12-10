"use client";

import { useCallback } from "react";

import { useQuery } from "@/hooks/useQuery";
import { openChatService } from "@/services/chat/openChatService";
import type {
    ChatRoomMemberRole,
    OpenChatMemberProfile,
    OpenChatProfileSnapshot,
} from "@/types/chat";

interface UseOpenChatMyProfileParams {
    roomId: number;
    enabled: boolean;
}

/**
 * 有効な公開チャットに限り現在の利用者のプロフィールを読み取り、再取得と部分更新を返す。
 * 別の参加者に届いたプロフィール・役割通知はキャッシュに反映しない。
 */
export function useOpenChatMyProfile({
    roomId,
    enabled,
}: UseOpenChatMyProfileParams) {
    // キャッシュを部屋 ID で分け、無効時は照会キーを割り当てない。
    const { data, isLoading, isError, mutate } = useQuery({
        keys: enabled
            ? (["open-chat-my-profile", roomId] as const)
            : null,
        fetcher: (_resource: string, targetRoomId: number) =>
            openChatService.getMyProfile(targetRoomId),
        enabled,
    });

    const reload = useCallback(async () => {
        await mutate(undefined, true);
    }, [mutate]);

    // 対象を保存済みの参加者 ID で確認してからプロフィールを合成する。
    const applyProfile = useCallback(
        async (profile: OpenChatMemberProfile | OpenChatProfileSnapshot) => {
            await mutate(
                (current) =>
                    current?.openChatMemberId === profile.openChatMemberId
                        ? { ...current, ...profile }
                        : current,
                false,
            );
        },
        [mutate],
    );

    const applyRole = useCallback(
        async (openChatMemberId: number, role: ChatRoomMemberRole) => {
            await mutate(
                (current) =>
                    current?.openChatMemberId === openChatMemberId
                        ? { ...current, role }
                        : current,
                false,
            );
        },
        [mutate],
    );

    return {
        profile: data ?? null,
        isLoading,
        loadErrorCode: isError ? ("LOAD_FAILED" as const) : null,
        reload,
        applyProfile,
        applyRole,
    };
}
