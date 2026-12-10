import { apiClient } from "@/lib/apiClient";
import { dispatchApiResponseError } from "@/services/common/apiErrorEvent";

import type {
    ChatDefaultLanguageSettings,
    ChatDefaultLanguageSettingsUpdateRequest,
    ChatLanguageSettings,
    ChatLanguageSettingsUpdateRequest,
    ChatMessage,
    ChatMessageAnchorListResponse,
    ChatMessageCreateRequest,
    ChatMessageListResponse,
    ChatMessageTranslation,
    ChatRoom,
    ChatRoomCreateRequest,
    ChatRoomListResponse,
    ChatRoomMemberListResponse,
    ChatRoomReadRequest,
    ChatRoomReadResponse,
} from "@/types/chat";
import type { ResponseDto } from "@/types/common";
import { normalizeChatLanguageSettingsRequest } from "@/utils/chat/chatLanguageSettings";

export class ChatApiError extends Error {
    readonly status: number;
    readonly errorCode: string | null;

    /** 서버의 HTTP 상태와 선택적 오류 코드를 제공해 경로 폴백과 사용자 안내가 같은 오류를 해석하게 한다. */
    constructor(status: number, errorCode: string | null = null) {
        super(
            errorCode
                ? `Chat API request failed. status=${status}, errorCode=${errorCode}`
                : `Chat API request failed. status=${status}`,
        );
        this.name = "ChatApiError";
        this.status = status;
        this.errorCode = errorCode;
    }
}

/** 채팅 API의 404 응답인지 판별한다. 공개 요청 경로의 호환 폴백은 이 경우에만 허용한다. */
export const isChatApiNotFoundError = (error: unknown) =>
    error instanceof ChatApiError && error.status === 404;

// 채팅 응답의 본문을 푼다. HTTP 오류는 오류 이벤트를 발행한 뒤 상태와 서버 오류 코드를 담아 던진다.
async function parseBody<T>(response: Response): Promise<T> {
    if (!response.ok) {
        let errorCode: string | null = null;

        try {
            const errorResponse = (await response.json()) as {
                body?: { errorCode?: string } | null;
            };
            errorCode = errorResponse.body?.errorCode ?? null;
        } catch {
            // 오류 응답 본문이 없더라도 HTTP 상태 기반 처리는 유지한다.
        }

        // 오류 본문을 먼저 시도해 전역 안내에 서버 코드를 포함한다. 본문을 읽기 어려워도 응답 상태는 전달한다.
        dispatchApiResponseError({
            status: response.status,
            domainName: "Chat",
            errorCode,
            url: response.url,
        });
        throw new ChatApiError(response.status, errorCode);
    }

    const data = (await response.json()) as ResponseDto<T>;
    return data.body;
}

// 현재 경로에 먼저 요청하고 해당 경로가 404를 반환할 때 한 번만 구 경로를 시도한다. 다른 예외는 호출자에게 전파한다.
async function requestWithLegacyFallback<T>(
    primaryRequest: () => Promise<T>,
    legacyRequest: () => Promise<T>,
): Promise<T> {
    try {
        return await primaryRequest();
    } catch (error) {
        if (isChatApiNotFoundError(error)) {
            return legacyRequest();
        }

        throw error;
    }
}

export const chatService = {
    /** 가입 조건과 방 설정을 전송해 새 방을 만든다. 서버가 확정한 방 모델을 반환한다. */
    createRoom: async (request: ChatRoomCreateRequest): Promise<ChatRoom> => {
        const response = await apiClient("/chat/rooms", {
            method: "POST",
            body: JSON.stringify(request),
        });
        return parseBody<ChatRoom>(response);
    },

    /** 현재 세션으로 접근할 수 있는 채팅방의 목록 응답을 조회한다. */
    getRooms: async (): Promise<ChatRoomListResponse> => {
        const response = await apiClient("/chat/rooms", {
            method: "GET",
        });
        return parseBody<ChatRoomListResponse>(response);
    },

    /** 방 ID로 상세 정보를 조회한다. 접근 실패는 HTTP 상태를 담은 채팅 오류로 전달한다. */
    getRoom: async (roomId: string | number): Promise<ChatRoom> => {
        const response = await apiClient(`/chat/rooms/${roomId}`, {
            method: "GET",
        });
        return parseBody<ChatRoom>(response);
    },

    /** 지정한 방의 참여자 목록과 서버가 반환하는 목록 메타데이터를 조회한다. */
    getMembers: async (
        roomId: string | number,
    ): Promise<ChatRoomMemberListResponse> => {
        const response = await apiClient(`/chat/rooms/${roomId}/members`, {
            method: "GET",
        });
        return parseBody<ChatRoomMemberListResponse>(response);
    },

    /** 현재 계정의 새 채팅에 적용되는 기본 언어 설정을 조회한다. */
    getMyDefaultLanguageSettings:
        async (): Promise<ChatDefaultLanguageSettings> => {
            const response = await apiClient(
                "/users/me/chat-language-settings",
                {
                    method: "GET",
                },
            );
            return parseBody<ChatDefaultLanguageSettings>(response);
        },

    /** 언어 변경 요청을 저장 형식으로 정규화한 뒤 현재 계정의 기본값을 수정하고 서버 결과를 반환한다. */
    updateMyDefaultLanguageSettings: async (
        request: ChatDefaultLanguageSettingsUpdateRequest,
    ): Promise<ChatDefaultLanguageSettings> => {
        const response = await apiClient("/users/me/chat-language-settings", {
            method: "PATCH",
            body: JSON.stringify(
                normalizeChatLanguageSettingsRequest(request),
            ),
        });
        return parseBody<ChatDefaultLanguageSettings>(response);
    },

    /** 지정 방에서 현재 사용자에게 적용되는 언어 설정을 조회한다. 현재 경로가 없을 때 구 멤버 경로를 사용한다. */
    getMyLanguageSettings: async (
        roomId: string | number,
    ): Promise<ChatLanguageSettings> => {
        return requestWithLegacyFallback(
            async () => {
                const response = await apiClient(
                    `/chat/rooms/${roomId}/language-settings`,
                    {
                        method: "GET",
                    },
                );
                return parseBody<ChatLanguageSettings>(response);
            },
            async () => {
                const response = await apiClient(
                    `/chat/rooms/${roomId}/members/me/language`,
                    {
                        method: "GET",
                    },
                );
                return parseBody<ChatLanguageSettings>(response);
            },
        );
    },

    /** 현재 사용자의 방별 언어 설정을 바꾼다. 어느 호환 경로가 응답하든 같은 정규화 본문을 보낸다. */
    updateMyLanguageSettings: async (
        roomId: string | number,
        request: ChatLanguageSettingsUpdateRequest,
    ): Promise<ChatLanguageSettings> => {
        // 엔드포인트를 선택하기 전에 변경 요청의 모양을 고정해 폴백에도 동일한 계약이 적용되게 한다.
        const normalizedRequest = normalizeChatLanguageSettingsRequest(request);

        return requestWithLegacyFallback(
            async () => {
                const response = await apiClient(
                    `/chat/rooms/${roomId}/language-settings`,
                    {
                        method: "PATCH",
                        body: JSON.stringify(normalizedRequest),
                    },
                );
                return parseBody<ChatLanguageSettings>(response);
            },
            async () => {
                const response = await apiClient(
                    `/chat/rooms/${roomId}/members/me/language`,
                    {
                        method: "PATCH",
                        body: JSON.stringify(normalizedRequest),
                    },
                );
                return parseBody<ChatLanguageSettings>(response);
            },
        );
    },

    /** 방별 언어 재정의를 삭제한다. 현재 경로가 404일 때만 구 경로로 동일한 삭제를 요청한다. */
    resetMyLanguageSettings: async (
        roomId: string | number,
    ): Promise<ChatLanguageSettings> => {
        return requestWithLegacyFallback(
            async () => {
                const response = await apiClient(
                    `/chat/rooms/${roomId}/language-settings`,
                    {
                        method: "DELETE",
                    },
                );
                return parseBody<ChatLanguageSettings>(response);
            },
            async () => {
                const response = await apiClient(
                    `/chat/rooms/${roomId}/members/me/language`,
                    {
                        method: "DELETE",
                    },
                );
                return parseBody<ChatLanguageSettings>(response);
            },
        );
    },

    /** 방의 읽음 위치를 서버에 저장한다. 나머지 미확인 수는 로컬 추정치 대신 서버 응답으로 받는다. */
    markRoomAsRead: async (
        roomId: string | number,
        request: ChatRoomReadRequest,
    ): Promise<ChatRoomReadResponse> => {
        const response = await apiClient(`/chat/rooms/${roomId}/read`, {
            method: "PATCH",
            body: JSON.stringify(request),
        });
        return parseBody<ChatRoomReadResponse>(response);
    },

    /** 방의 메시지 페이지를 받는다. 커서를 생략하면 서버 기본 페이지를 조회한다. */
    getMessages: async (
        roomId: string | number,
        cursorId?: number | null,
    ): Promise<ChatMessageListResponse> => {
        const searchParams = new URLSearchParams();
        if (cursorId != null) {
            searchParams.set("cursorId", String(cursorId));
        }

        // 선택적 커서를 먼저 인코딩해 값이 있을 때만 쿼리가 붙은 요청 경로를 만든다.
        const query = searchParams.toString();
        const endpoint = query
            ? `/chat/rooms/${roomId}/messages?${query}`
            : `/chat/rooms/${roomId}/messages`;
        const response = await apiClient(endpoint, {
            method: "GET",
        });
        return parseBody<ChatMessageListResponse>(response);
    },

    /** 지정 메시지 앞뒤로 범위를 지정해 문맥을 조회한다. 양쪽 크기를 생략하면 각각 5건, 30건을 요청한다. */
    getMessagesAroundAnchor: async (
        roomId: string | number,
        anchorMessageId: number,
        beforeSize = 5,
        afterSize = 30,
    ): Promise<ChatMessageAnchorListResponse> => {
        const searchParams = new URLSearchParams({
            anchorMessageId: String(anchorMessageId),
            beforeSize: String(beforeSize),
            afterSize: String(afterSize),
        });
        const response = await apiClient(
            `/chat/rooms/${roomId}/messages/anchor?${searchParams.toString()}`,
            { method: "GET" },
        );
        return parseBody<ChatMessageAnchorListResponse>(response);
    },

    /** 지정 커서 뒤의 메시지를 조회한다. 크기를 생략하면 30건을 요청한다. */
    getMessagesAfter: async (
        roomId: string | number,
        cursorId: number,
        size = 30,
    ): Promise<ChatMessageListResponse> => {
        const searchParams = new URLSearchParams({
            cursorId: String(cursorId),
            size: String(size),
        });
        const response = await apiClient(
            `/chat/rooms/${roomId}/messages/after?${searchParams.toString()}`,
            { method: "GET" },
        );
        return parseBody<ChatMessageListResponse>(response);
    },

    /** 지정 방에 메시지 작성 요청을 보낸다. 응답에는 서버가 확정한 메시지 ID와 본문이 들어 있다. */
    createMessage: async (
        roomId: string | number,
        request: ChatMessageCreateRequest,
    ): Promise<ChatMessage> => {
        const response = await apiClient(`/chat/rooms/${roomId}/messages`, {
            method: "POST",
            body: JSON.stringify(request),
        });
        return parseBody<ChatMessage>(response);
    },

    /** 지정 메시지의 대상 언어 번역을 재요청한다. 빈 언어는 서버에 전송하기 전에 오류로 처리한다. */
    retryMessageTranslation: async (
        roomId: string | number,
        messageId: string | number,
        languageCode: string,
    ): Promise<ChatMessageTranslation> => {
        const normalizedLanguageCode = languageCode.trim().toLowerCase();
        if (!normalizedLanguageCode) {
            throw new Error("languageCode is required to retry translation.");
        }


        // 경로를 만들기 전에 언어를 정규화해 별도 번역 대상을 가리키는 잘못된 재시도를 피한다.
        const response = await apiClient(
            `/chat/rooms/${roomId}/messages/${messageId}/translations/${normalizedLanguageCode}/retry`,
            {
                method: "POST",
            },
        );
        return parseBody<ChatMessageTranslation>(response);
    },
};
