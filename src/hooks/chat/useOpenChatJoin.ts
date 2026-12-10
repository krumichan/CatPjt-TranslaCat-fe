"use client";

import { useCallback, useRef, useState } from "react";

import { useRouter } from "@/navigation";
import { getApiErrorCode } from "@/services/common/responseParser";
import { openChatService } from "@/services/chat/openChatService";
import type {
    OpenChatProfileFormMode,
    OpenChatProfileFormValue,
    OpenChatRoomDetail,
} from "@/types/chat";
import { invalidateOpenChatRoomListCache } from "@/utils/chat/openChatCache";

export type OpenChatJoinErrorCode =
    | "JOIN_ROOM_FULL"
    | "JOIN_ROOM_CLOSED"
    | "JOIN_BANNED"
    | "NICKNAME_REQUIRED"
    | "NICKNAME_TOO_LONG"
    | "JOIN_FAILED"
    | "PROFILE_IMAGE_FAILED_AFTER_JOIN";

export type OpenChatJoinProcessStage =
    | "SAVING"
    | "UPLOADING"
    | "DELETING";

interface UseOpenChatJoinParams {
    roomId: number;
    room: OpenChatRoomDetail | null;
    onRoomChanged: (room: OpenChatRoomDetail) => void;
    onReloadRoom: () => Promise<OpenChatRoomDetail | null>;
}

interface UseOpenChatJoinResult {
    isOpen: boolean;
    mode: OpenChatProfileFormMode;
    isSubmitting: boolean;
    processStage: OpenChatJoinProcessStage | null;
    errorCode: OpenChatJoinErrorCode | null;
    joinedPendingImage: boolean;
    open: () => void;
    close: () => void;
    submit: (value: OpenChatProfileFormValue) => Promise<boolean>;
}

/**
 * 参加 API のエラーをフォーム用のコードに変換し、対応不明の場合は共通の参加失敗を返す。
 */
function mapJoinError(error: unknown): OpenChatJoinErrorCode {
    switch (getApiErrorCode(error)) {
        case "OPEN_CHAT_ROOM_FULL":
            return "JOIN_ROOM_FULL";
        case "OPEN_CHAT_ROOM_CLOSED":
            return "JOIN_ROOM_CLOSED";
        case "OPEN_CHAT_MEMBER_ACCESS_DENIED":
        case "OPEN_CHAT_MEMBER_BANNED":
            return "JOIN_BANNED";
        case "OPEN_CHAT_NICKNAME_REQUIRED":
        case "OPEN_CHAT_JOIN_PROFILE_REQUIRED":
            return "NICKNAME_REQUIRED";
        case "OPEN_CHAT_NICKNAME_TOO_LONG":
            return "NICKNAME_TOO_LONG";
        default:
            return "JOIN_FAILED";
    }
}

/**
 * 公開チャットの参加・再参加フォームを管理する。参加後は画像の登録・削除を処理して部屋へ移動する。
 * 後続処理の失敗後も参加済みの部屋を記録して、再試行時に二度参加しないようにする。
 */
export function useOpenChatJoin({
    roomId,
    room,
    onRoomChanged,
    onReloadRoom,
}: UseOpenChatJoinParams): UseOpenChatJoinResult {
    const router = useRouter();
    const submitLockRef = useRef(false);
    const [isOpen, setIsOpen] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [processStage, setProcessStage] =
        useState<OpenChatJoinProcessStage | null>(null);
    const [errorCode, setErrorCode] =
        useState<OpenChatJoinErrorCode | null>(null);
    const [joinedRoom, setJoinedRoom] =
        useState<OpenChatRoomDetail | null>(null);

    const mode: OpenChatProfileFormMode = room?.myOpenProfile
        ? "rejoin"
        : "join";

    const open = useCallback(() => {
        setErrorCode(null);
        setIsOpen(true);
    }, []);

    const close = useCallback(() => {
        if (!isSubmitting) {
            setIsOpen(false);
            setErrorCode(null);
        }
    }, [isSubmitting]);

    const submit = useCallback(
        async (value: OpenChatProfileFormValue) => {
            if (submitLockRef.current || !room) {
                return false;
            }

            // React の描画更新を待つ前にロックし、連続操作からの二重送信を防ぐ。
            submitLockRef.current = true;
            setIsSubmitting(true);
            setErrorCode(null);

            let targetRoom = joinedRoom;

            try {
                // 画像 API が参加情報を必要とするため先に参加し、次回のために成立した部屋を保存する。
                if (!targetRoom) {
                    setProcessStage("SAVING");
                    targetRoom = await openChatService.joinRoom(roomId, {
                        profile: {
                            nickname: value.nickname,
                            profileImageObjectKey: null,
                        },
                    });
                    setJoinedRoom(targetRoom);
                    onRoomChanged(targetRoom);
                }

                // 再試行で部屋が確定済みなら、ここからプロフィール画像の処理だけを進める。
                if (value.imageFile) {
                    setProcessStage("UPLOADING");
                    await openChatService.uploadMyProfileImage(
                        roomId,
                        value.imageFile,
                    );
                } else if (value.removeImage) {
                    setProcessStage("DELETING");
                    await openChatService.deleteMyProfileImage(roomId);
                }

                // 部屋の一覧を最新化した後で入室し、参加前の一覧が画面に残らないようにする。
                await invalidateOpenChatRoomListCache();
                router.push(`/chat/rooms/${roomId}`);
                return true;
            } catch (error) {
                console.error("Failed to join OPEN chat room.", error);

                // 参加済みの場合は入力を保持し、定員や閉鎖・退出制限なら最新の部屋情報を読み直す。
                if (targetRoom) {
                    setErrorCode("PROFILE_IMAGE_FAILED_AFTER_JOIN");
                } else {
                    const nextError = mapJoinError(error);
                    setErrorCode(nextError);

                    if (
                        nextError === "JOIN_ROOM_FULL" ||
                        nextError === "JOIN_ROOM_CLOSED" ||
                        nextError === "JOIN_BANNED"
                    ) {
                        await onReloadRoom();
                    }
                }
                return false;
            } finally {
                submitLockRef.current = false;
                setIsSubmitting(false);
                setProcessStage(null);
            }
        },
        [
            joinedRoom,
            onReloadRoom,
            onRoomChanged,
            room,
            roomId,
            router,
        ],
    );

    return {
        isOpen,
        mode,
        isSubmitting,
        processStage,
        errorCode,
        joinedPendingImage: joinedRoom !== null,
        open,
        close,
        submit,
    };
}
