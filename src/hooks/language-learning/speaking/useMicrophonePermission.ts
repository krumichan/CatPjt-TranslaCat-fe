"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import {
    MicrophoneAccessError,
    queryMicrophonePermission,
    requestMicrophoneStream,
    stopMicrophoneStream,
    supportsAudioRecording,
} from "@/features/language-learning/speaking/recorder/mediaRecorderAdapter";
import type { MicrophoneFailureReason } from "@/features/language-learning/speaking/recorder/mediaRecorderAdapter";

export type MicrophonePermissionState =
    | "CHECKING"
    | "PROMPT"
    | "GRANTED"
    | "DENIED"
    | "UNAVAILABLE";

/** マイクの対応状況・権限と拒否理由を返す。request は許可を取り直して直後にストリームを閉じ、cancel は進行中の要求を破棄する。 */
export function useMicrophonePermission() {
    const [state, setState] = useState<MicrophonePermissionState>("CHECKING");
    const [failureReason, setFailureReason] =
        useState<MicrophoneFailureReason | null>(null);
    const [isRequesting, setIsRequesting] = useState(false);
    const epochRef = useRef(0);
    const pendingRef = useRef<AbortController | null>(null);

    // 録音 API の対応を先に調べ、対応する場合にだけブラウザーの権限を読む。
    const check = useCallback(async () => {
        const epoch = ++epochRef.current;
        if (!supportsAudioRecording()) {
            if (epoch === epochRef.current) {
                setState("UNAVAILABLE");
                setFailureReason("UNSUPPORTED");
            }
            return;
        }

        const permission = await queryMicrophonePermission();
        if (epoch !== epochRef.current) return;
        if (permission === "granted") {
            setState("GRANTED");
            setFailureReason(null);
            return;
        }
        if (permission === "denied") {
            setState("DENIED");
            setFailureReason("DENIED");
            return;
        }

        setState("PROMPT");
        setFailureReason(null);
    }, []);

    useEffect(() => {
        const epoch = epochRef;
        const pending = pendingRef;
        void check();
        return () => {
            epoch.current++;
            pending.current?.abort();
            pending.current = null;
        };
    }, [check]);

    // 同時の許可要求を防ぎ、世代を更新して初期チェックの古い応答を無視する。
    const request = useCallback(async () => {
        if (pendingRef.current) return false;

        const controller = new AbortController();
        pendingRef.current = controller;
        const epoch = ++epochRef.current;
        setIsRequesting(true);
        try {
            const stream = await requestMicrophoneStream({ signal: controller.signal });

            // 許可を確認するだけなので、新しい結果が不要になっていてもトラックは必ず閉じる。
            stopMicrophoneStream(stream);
            if (epoch !== epochRef.current) return false;
            setState("GRANTED");
            setFailureReason(null);
            return true;
        } catch (error) {
            if (epoch !== epochRef.current) return false;
            const reason =
                error instanceof MicrophoneAccessError
                    ? error.reason
                    : "UNKNOWN";
            setFailureReason(reason);
            setState(reason === "UNSUPPORTED" ? "UNAVAILABLE"
                : reason === "DENIED" ? "DENIED" : "PROMPT");
            return false;
        } finally {
            if (epoch === epochRef.current) {
                pendingRef.current = null;
                setIsRequesting(false);
            }
        }
    }, []);

    // 中断を要求する前に世代を無効化し、遅い応答で画面状態を戻さない。
    const cancel = useCallback(() => {
        if (!pendingRef.current) return;
        epochRef.current++;
        pendingRef.current.abort();
        pendingRef.current = null;
        setIsRequesting(false);
        setState("PROMPT");
        setFailureReason("CANCELLED");
    }, []);

    return {
        state,
        failureReason,
        isRequesting,
        request,
        cancel,
        check,
        canRecord: state === "GRANTED",
    };
}
