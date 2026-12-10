"use client";

import { useCallback, useRef, useState } from "react";

import { mapOpenChatCreateApiError } from "@/hooks/chat/openChatCreateErrorMapper";
import type {
    OpenChatCreateProcessStage,
    OpenChatCreateSubmitErrorCode,
    UseOpenChatCreateResult,
} from "@/hooks/chat/openChatCreateTypes";
import { useOpenChatCreateRoomForm } from "@/hooks/chat/useOpenChatCreateRoomForm";
import { useRouter } from "@/navigation";
import { openChatService } from "@/services/chat/openChatService";
import type { OpenChatProfileFormValue } from "@/types/chat";
import { invalidateOpenChatRoomListCache } from "@/utils/chat/openChatCache";

/**
 * 公開チャットの作成フォームと送信・取消の操作を返す。部屋作成後にプロフィールで失敗した場合、
 * 確定した部屋を保持して再作成を避け、変更された名前や未完了の画像処理から再試行できる。
 */
export function useOpenChatCreate(): UseOpenChatCreateResult {
    const router = useRouter();
    const submitLockRef = useRef(false);

    const [profileErrorCode, setProfileErrorCode] =
        useState<string | null>(null);
    const [submitErrorCode, setSubmitErrorCode] =
        useState<OpenChatCreateSubmitErrorCode | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [processStage, setProcessStage] =
        useState<OpenChatCreateProcessStage | null>(null);
    const [createdRoomId, setCreatedRoomId] =
        useState<number | null>(null);
    const [createdOwnerNickname, setCreatedOwnerNickname] =
        useState<string | null>(null);

    const clearSubmitError = useCallback(() => {
        setSubmitErrorCode(null);
    }, []);

    // 作成後は部屋設定を固定し、残っているプロフィール処理だけを変更できるようにする。
    const {
        controller: roomForm,
        validate: validateRoomFields,
        applyServerError,
    } = useOpenChatCreateRoomForm({
        isDisabled: isSubmitting,
        isLocked: createdRoomId !== null,
        onInputChanged: clearSubmitError,
    });
    const {
        name,
        description,
        visibility,
        maxMemberCount,
    } = roomForm;

    const applyApiError = useCallback(
        (
            error: unknown,
            stage: OpenChatCreateProcessStage,
            targetRoomId: number | null,
        ) => {
            const mapped = mapOpenChatCreateApiError(error);
            const roomField = mapped.roomField;
            const roomError = mapped.roomError;

            // 項目固有のエラーを先に扱い、対応しない失敗だけ現在の処理段階で分類する。
            if (roomField && roomError) {
                applyServerError(roomField, roomError);
                return;
            }

            if (mapped.profileError) {
                setProfileErrorCode(mapped.profileError);
                return;
            }

            if (targetRoomId !== null && stage === "UPLOADING") {
                setSubmitErrorCode(
                    "IMAGE_UPLOAD_FAILED_AFTER_CREATE",
                );
                return;
            }

            if (targetRoomId !== null && stage === "SAVING") {
                setSubmitErrorCode(
                    "PROFILE_SYNC_FAILED_AFTER_CREATE",
                );
                return;
            }

            setSubmitErrorCode("CREATE_FAILED");
        },
        [applyServerError],
    );

    const submit = useCallback(
        async (profileValue: OpenChatProfileFormValue) => {
            if (submitLockRef.current || !validateRoomFields()) {
                return false;
            }

            // 状態更新が描画されるのを待つ前にロックし、連続クリックからの重複作成を防ぐ。
            submitLockRef.current = true;
            setIsSubmitting(true);
            setSubmitErrorCode(null);
            setProfileErrorCode(null);

            let targetRoomId = createdRoomId;
            let ownerNickname = createdOwnerNickname;
            let stage: OpenChatCreateProcessStage = "CREATING";

            try {
                // 最初に部屋を確定し、既に作成済みなら変わったニックネームだけを同期する。
                if (targetRoomId === null) {
                    setProcessStage(stage);
                    const createdRoom = await openChatService.createRoom({
                        name: name.trim(),
                        description: description.trim(),
                        visibility,
                        maxMemberCount: Number(maxMemberCount),
                        ownerProfile: {
                            nickname: profileValue.nickname,
                            profileImageObjectKey: null,
                        },
                    });

                    targetRoomId = createdRoom.id;
                    ownerNickname =
                        createdRoom.myOpenProfile?.nickname ??
                        profileValue.nickname;
                    setCreatedRoomId(createdRoom.id);
                    setCreatedOwnerNickname(ownerNickname);
                } else if (profileValue.nickname !== ownerNickname) {
                    stage = "SAVING";
                    setProcessStage(stage);
                    const updatedProfile =
                        await openChatService.updateMyProfile(
                            targetRoomId,
                            { nickname: profileValue.nickname },
                        );
                    ownerNickname = updatedProfile.nickname;
                    setCreatedOwnerNickname(ownerNickname);
                }

                // 部屋と所有者のプロフィールが揃ってから画像を送信する。
                if (profileValue.imageFile) {
                    stage = "UPLOADING";
                    setProcessStage(stage);
                    await openChatService.uploadMyProfileImage(
                        targetRoomId,
                        profileValue.imageFile,
                    );
                }

                // 必要な保存が終わってから一覧を更新し、確定した部屋へ移動する。
                await invalidateOpenChatRoomListCache();
                router.push(`/chat/rooms/${targetRoomId}`);
                return true;
            } catch (error) {
                console.error("Failed to create OPEN chat room.", error);
                applyApiError(error, stage, targetRoomId);
                return false;
            } finally {
                submitLockRef.current = false;
                setIsSubmitting(false);
                setProcessStage(null);
            }
        },
        [
            applyApiError,
            createdOwnerNickname,
            createdRoomId,
            description,
            maxMemberCount,
            name,
            router,
            validateRoomFields,
            visibility,
        ],
    );

    const cancel = useCallback(() => {
        if (isSubmitting) {
            return;
        }

        // 作成済みなら取消で部屋を破棄せず、確定した部屋へ移動する。
        router.push(
            createdRoomId === null
                ? "/chat"
                : `/chat/rooms/${createdRoomId}`,
        );
    }, [createdRoomId, isSubmitting, router]);

    return {
        roomForm,
        submission: {
            createdRoomId,
            isSubmitting,
            processStage,
            profileErrorCode,
            submitErrorCode,
            validateRoomFields,
            submit,
            cancel,
        },
    };
}
