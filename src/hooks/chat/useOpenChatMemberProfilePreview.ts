"use client";

import { useCallback, useRef, useState } from "react";

import { openChatService } from "@/services/chat/openChatService";
import type {
    ChatRoomMemberRole,
    OpenChatMemberProfile,
    OpenChatProfileSnapshot,
} from "@/types/chat";

/**
 * 指定の公開チャットの参加者プロフィールを取得し、選択・読み込み・失敗状態と更新操作を返す。
 * 取得中に到着したプロフィールとオンライン状態の新しい通知を優先し、過去の取得が表示を巻き戻さないようにする。
 */
export function useOpenChatMemberProfilePreview(roomId: number) {
    const [selectedMemberId, setSelectedMemberId] =
        useState<number | null>(null);
    const [profile, setProfile] =
        useState<OpenChatMemberProfile | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [loadErrorCode, setLoadErrorCode] =
        useState<"LOAD_FAILED" | null>(null);
    const requestSequenceRef = useRef(0);
    const profilePatchVersionRef = useRef(new Map<number, number>());
    const latestProfilePatchRef = useRef(
        new Map<number, OpenChatProfileSnapshot>(),
    );
    const presencePatchVersionRef = useRef(new Map<number, number>());
    const latestPresencePatchRef = useRef(new Map<number, boolean>());

    const openProfile = useCallback(
        async (openChatMemberId: number) => {
            // HTTP 開始時点の二つの通知バージョンを記録し、待機中の変更だけを後から上書きする。
            const sequence = ++requestSequenceRef.current;
            const patchVersionAtRequest =
                profilePatchVersionRef.current.get(openChatMemberId) ?? 0;
            const presencePatchVersionAtRequest =
                presencePatchVersionRef.current.get(openChatMemberId) ?? 0;
            setSelectedMemberId(openChatMemberId);
            setProfile(null);
            setLoadErrorCode(null);
            setIsLoading(true);

            try {
                const nextProfile =
                    await openChatService.getMemberProfile(
                        roomId,
                        openChatMemberId,
                    );

                // 別の参加者が選ばれた場合は、更新を組み合わせる前にこの応答を破棄する。
                if (sequence !== requestSequenceRef.current) {
                    return false;
                }

                // 最新のプロフィールを先に組み合わせ、別通路のオンライン通知を最後に適用する。
                const latestPatchVersion =
                    profilePatchVersionRef.current.get(
                        openChatMemberId,
                    ) ?? 0;
                const latestPatch =
                    latestProfilePatchRef.current.get(
                        openChatMemberId,
                    );

                const latestPresencePatchVersion =
                    presencePatchVersionRef.current.get(openChatMemberId) ?? 0;
                const latestOnline =
                    latestPresencePatchRef.current.get(openChatMemberId);
                const profileWithRealtimePatch =
                    latestPatch &&
                        latestPatchVersion > patchVersionAtRequest
                        ? { ...nextProfile, ...latestPatch }
                        : nextProfile;

                setProfile(
                    latestPresencePatchVersion >
                        presencePatchVersionAtRequest &&
                        latestOnline !== undefined
                        ? {
                            ...profileWithRealtimePatch,
                            online: latestOnline,
                        }
                        : profileWithRealtimePatch,
                );
                return true;
            } catch (error) {
                console.error(
                    "Failed to load OPEN chat member profile.",
                    error,
                );
                if (sequence === requestSequenceRef.current) {
                    setLoadErrorCode("LOAD_FAILED");
                }
                return false;
            } finally {
                if (sequence === requestSequenceRef.current) {
                    setIsLoading(false);
                }
            }
        },
        [roomId],
    );

    const retryProfile = useCallback(async () => {
        if (selectedMemberId === null) {
            return false;
        }
        return openProfile(selectedMemberId);
    }, [openProfile, selectedMemberId]);

    // 選択を閉じる前に世代を進め、進行中の取得から表示が復元されないようにする。
    const closeProfile = useCallback(() => {
        requestSequenceRef.current += 1;
        setSelectedMemberId(null);
        setProfile(null);
        setIsLoading(false);
        setLoadErrorCode(null);
    }, []);

    const applyProfile = useCallback(
        (nextProfile: OpenChatMemberProfile | OpenChatProfileSnapshot) => {
            const snapshot: OpenChatProfileSnapshot = {
                openChatMemberId: nextProfile.openChatMemberId,
                memberCode: nextProfile.memberCode,
                nickname: nextProfile.nickname,
                profileImageUrl: nextProfile.profileImageUrl,
                role: nextProfile.role,
            };
            const previousVersion =
                profilePatchVersionRef.current.get(
                    nextProfile.openChatMemberId,
                ) ?? 0;


            // API が待機中でも照合できるように、現在の表示を変更する前に通知の版と値を保存する。
            profilePatchVersionRef.current.set(
                nextProfile.openChatMemberId,
                previousVersion + 1,
            );
            latestProfilePatchRef.current.set(
                nextProfile.openChatMemberId,
                snapshot,
            );

            setProfile((current) =>
                current?.openChatMemberId ===
                    nextProfile.openChatMemberId
                    ? { ...current, ...snapshot }
                    : current,
            );
        },
        [],
    );

    const applyPresence = useCallback(
        (openChatMemberId: number, online: boolean) => {
            // プロフィールとは別にオンライン状態を記録し、片方の通知で他方を巻き戻さない。
            const previousVersion =
                presencePatchVersionRef.current.get(openChatMemberId) ?? 0;
            presencePatchVersionRef.current.set(
                openChatMemberId,
                previousVersion + 1,
            );
            latestPresencePatchRef.current.set(openChatMemberId, online);

            setProfile((current) =>
                current?.openChatMemberId === openChatMemberId
                    ? { ...current, online }
                    : current,
            );
        },
        [],
    );

    const applyRole = useCallback(
        (openChatMemberId: number, role: ChatRoomMemberRole) => {
            setProfile((current) =>
                current?.openChatMemberId === openChatMemberId
                    ? { ...current, role }
                    : current,
            );
        },
        [],
    );

    const removeMember = useCallback(
        (openChatMemberId: number) => {
            if (selectedMemberId === openChatMemberId) {
                closeProfile();
            }
        },
        [closeProfile, selectedMemberId],
    );

    return {
        selectedMemberId,
        profile,
        isOpen: selectedMemberId !== null,
        isLoading,
        loadErrorCode,
        openProfile,
        retryProfile,
        closeProfile,
        applyProfile,
        applyRole,
        applyPresence,
        removeMember,
    };
}
