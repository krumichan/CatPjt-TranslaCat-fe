import { apiClient } from "@/lib/apiClient";
import { parseResponseBody } from "@/services/common/responseParser";
import type {
    VoiceChannel,
    VoiceMeetingNotes,
    VoiceMeetingNoteSource,
    VoiceProcessingModes,
    VoiceSegmentListResponse,
    VoiceSessionCreateRequest,
    VoiceSessionListResponse,
    VoiceSessionResponse,
    VoiceSessionUpdateRequest,
    VoiceTranslationRetryResponse,
    VoiceWebSocketTicketResponse,
} from "@/types/voice";

const pendingCompletions = new Map<string, Promise<VoiceSessionResponse>>();

// 空でないパラメーターでパスのクエリを作る。数値の 0 は有効として残し、全て空なら元のパスを返す。
function withQuery(
    path: string,
    params: Record<string, string | number | null | undefined>,
) {
    const query = new URLSearchParams();

    Object.entries(params).forEach(([key, value]) => {
        if (value !== null && value !== undefined && value !== "") {
            query.set(key, String(value));
        }
    });

    const suffix = query.toString();
    return suffix ? `${path}?${suffix}` : path;
}

export const voiceSessionService = {
    /** 現在のアカウントと運用設定で選択できる処理モードを取得する。 */
    processingModes: async (signal: AbortSignal): Promise<VoiceProcessingModes> => {
        const response = await apiClient("/voice/sessions/processing-modes", { method: "GET", signal });
        return parseResponseBody<VoiceProcessingModes>(response, "VoiceProcessingModes");
    },

    create: async (
        request: VoiceSessionCreateRequest,
    ): Promise<VoiceSessionResponse> => {
        const response = await apiClient("/voice/sessions", {
            method: "POST",
            body: JSON.stringify(request),
        });

        return parseResponseBody<VoiceSessionResponse>(
            response,
            "VoiceSessionCreate",
        );
    },

    get: async (sessionId: string): Promise<VoiceSessionResponse> => {
        const response = await apiClient(`/voice/sessions/${sessionId}`, {
            method: "GET",
            signal: AbortSignal.timeout(10_000),
        });

        return parseResponseBody<VoiceSessionResponse>(
            response,
            "VoiceSession",
        );
    },

    listHistory: async (
        cursor: string | null = null,
        size = 50,
    ): Promise<VoiceSessionListResponse> => {
        const response = await apiClient(
            withQuery("/voice/sessions", { cursor, size }),
            { method: "GET" },
        );

        return parseResponseBody<VoiceSessionListResponse>(
            response,
            "VoiceSessionHistory",
        );
    },

    listSegments: async (
        sessionId: string,
        cursor: number | null = null,
        size = 50,
    ): Promise<VoiceSegmentListResponse> => {
        const response = await apiClient(
            withQuery(`/voice/sessions/${sessionId}/segments`, {
                cursor,
                size,
            }),
            { method: "GET" },
        );

        return parseResponseBody<VoiceSegmentListResponse>(
            response,
            "VoiceSegmentHistory",
        );
    },

    /** 保存済み発話を整理する。保存無効で終了した場合だけ、画面に残る確定原文を渡す。 */
    meetingNotes: async (
        sessionId: string,
        segments: VoiceMeetingNoteSource[] | undefined,
        signal: AbortSignal,
    ): Promise<VoiceMeetingNotes> => {
        const response = await apiClient(`/voice/sessions/${encodeURIComponent(sessionId)}/meeting-notes`, {
            method: "POST",
            body: JSON.stringify(segments ? { segments } : {}),
            signal,
        });

        return parseResponseBody<VoiceMeetingNotes>(response, "VoiceMeetingNotes");
    },

    update: async (
        sessionId: string,
        request: VoiceSessionUpdateRequest,
    ): Promise<VoiceSessionResponse> => {
        const response = await apiClient(`/voice/sessions/${sessionId}`, {
            method: "PATCH",
            body: JSON.stringify(request),
        });

        return parseResponseBody<VoiceSessionResponse>(
            response,
            "VoiceSessionUpdate",
        );
    },

    complete: (sessionId: string): Promise<VoiceSessionResponse> => {
        // 종료 버튼을 누른 뒤 페이지를 떠나도 동일 세션의 진행 중 요청을 함께 기다린다.
        const existing = pendingCompletions.get(sessionId);
        if (existing) return existing;

        const pending = (async () => {
            const response = await apiClient(
                `/voice/sessions/${sessionId}/complete`,
                // 서버의 마지막 발화 처리(최대 25초)와 응답 여유를 포함하되 영구 대기는 막는다.
                { method: "POST", signal: AbortSignal.timeout(35_000) },
            );
            return parseResponseBody<VoiceSessionResponse>(response, "VoiceSessionComplete");
        })().finally(() => {
            // 요청 실패 뒤에는 사용자가 종료를 다시 시도할 수 있게 한다.
            pendingCompletions.delete(sessionId);
        });
        pendingCompletions.set(sessionId, pending);
        return pending;
    },

    delete: async (sessionId: string): Promise<void> => {
        const response = await apiClient(`/voice/sessions/${sessionId}`, {
            method: "DELETE",
        });

        if (!response.ok) {
            await parseResponseBody<never>(response, "VoiceSessionDelete");
        }
    },

    issueWebSocketTicket: async (
        sessionId: string,
        channel: VoiceChannel,
        signal?: AbortSignal,
    ): Promise<VoiceWebSocketTicketResponse> => {
        const response = await apiClient(
            `/voice/sessions/${sessionId}/channels/${channel}/ticket`,
            { method: "POST", signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(10_000)]) : AbortSignal.timeout(10_000) },
        );

        return parseResponseBody<VoiceWebSocketTicketResponse>(
            response,
            "VoiceWebSocketTicket",
        );
    },

    retryTranslation: async (
        sessionId: string,
        segmentId: number,
    ): Promise<VoiceTranslationRetryResponse> => {
        const response = await apiClient(
            `/voice/sessions/${sessionId}/segments/${segmentId}/retry-translation`,
            { method: "POST" },
        );

        return parseResponseBody<VoiceTranslationRetryResponse>(
            response,
            "VoiceTranslationRetry",
        );
    },
};
