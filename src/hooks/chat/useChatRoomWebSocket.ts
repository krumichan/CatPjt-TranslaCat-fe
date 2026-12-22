"use client";

import { Client, type IMessage } from "@stomp/stompjs";
import { useSession } from "next-auth/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { isTemporaryAuthError, isTerminalAuthError } from "@/lib/authError";
import { getChatWebSocketSession } from "@/lib/chatWebSocketSession";
import { AUTH_SIGN_OUT_STARTED_EVENT, AUTH_UNAUTHORIZED_EVENT } from "@/lib/authEvents";

import type { ChatMessage, ChatMessageTranslation, } from "@/types/chat";
import type {
    ChatMemberReadUpdatedEvent,
    ChatPresenceChangedEvent,
    ChatReadUpdatedEvent,
    ChatRoomMembersChangedEvent,
    ChatWebSocketConnectionStatus,
    ChatWebSocketEvent,
    OpenChatMemberBannedEvent,
    OpenChatMemberRoleUpdatedEvent,
    OpenChatProfileUpdatedEvent,
    OpenChatRoomClosedEvent,
} from "@/types/chatWebSocket";
import {
    extractChatMemberReadUpdatedEvent,
    extractChatMessageFromEvent,
    extractChatPresenceChangedEvent,
    extractChatReadUpdatedEvent,
    extractChatRoomMembersChangedEvent,
    extractOpenChatMemberBannedEvent,
    extractOpenChatMemberRoleUpdatedEvent,
    extractOpenChatProfileUpdatedEvent,
    extractOpenChatRoomClosedEvent,
    extractTranslationResultFromEvent,
    getChatWebSocketEventType,
} from "@/utils/chat/chatWebSocketParser";
import { getChatWebSocketUrl } from "@/utils/websocket";
import { chatMessageBody } from "@/utils/chat/messageContent";

type ChatWebSocketSendErrorCode = "NOT_CONNECTED" | "SEND_UNCONFIRMED";
type PendingSend = {
    receipt: string;
    finish: (confirmed: boolean) => void;
};

interface UseChatRoomWebSocketParams {
    roomId: number;
    accessToken: string | null;
    enabled?: boolean;
    openChatEventsEnabled?: boolean;
    onMessageCreated: (message: ChatMessage) => void;
    onTranslationCompleted?: (
        messageId: number,
        translation: ChatMessageTranslation,
    ) => void;
    onReadUpdated?: (event: ChatReadUpdatedEvent) => void;
    onMemberReadUpdated?: (
        event: ChatMemberReadUpdatedEvent,
    ) => void;
    onRoomMembersChanged?: (
        event: ChatRoomMembersChangedEvent,
    ) => void;
    onPresenceChanged?: (event: ChatPresenceChangedEvent) => void;
    onOpenChatProfileUpdated?: (
        event: OpenChatProfileUpdatedEvent,
    ) => void;
    onOpenChatMemberRoleUpdated?: (
        event: OpenChatMemberRoleUpdatedEvent,
    ) => void;
    onOpenChatMemberBanned?: (
        event: OpenChatMemberBannedEvent,
    ) => void;
    onCurrentUserOpenChatMemberBanned?: (
        event: OpenChatMemberBannedEvent,
    ) => void;
    onOpenChatRoomClosed?: (
        event: OpenChatRoomClosedEvent,
    ) => void;
    onReconnectSyncRequested?: () => Promise<void>;
}

interface UseChatRoomWebSocketResult {
    connectionStatus: ChatWebSocketConnectionStatus;
    isConnected: boolean;
    isSending: boolean;
    sendErrorCode: ChatWebSocketSendErrorCode | null;
    sendMessage: (content: string) => Promise<boolean>;
}

export const useChatRoomWebSocket = ({
    roomId,
    accessToken,
    enabled = true,
    openChatEventsEnabled = false,
    onMessageCreated,
    onTranslationCompleted,
    onReadUpdated,
    onMemberReadUpdated,
    onRoomMembersChanged,
    onPresenceChanged,
    onOpenChatProfileUpdated,
    onOpenChatMemberRoleUpdated,
    onOpenChatMemberBanned,
    onCurrentUserOpenChatMemberBanned,
    onOpenChatRoomClosed,
    onReconnectSyncRequested,
}: UseChatRoomWebSocketParams): UseChatRoomWebSocketResult => {
    const { data: session } = useSession();
    const loginSessionId = session?.loginSessionId ?? null;
    const clientRef = useRef<Client | null>(null);
    const pendingSend = useRef<PendingSend | null>(null);
    const sendSequence = useRef(0);
    const connectionKeyRef = useRef<string | null>(null);

    /**
     * 같은 roomId와 accessToken으로 Client가 다시 생성되더라도
     * 이전 Client의 지연된 close/error callback이 최신 상태를
     * 덮어쓰지 못하도록 연결 세대를 구분한다.
     */
    const connectionGenerationRef = useRef(0);

    const eventHandlersRef = useRef({
        onMessageCreated,
        onTranslationCompleted,
        onReadUpdated,
        onMemberReadUpdated,
        onRoomMembersChanged,
        onPresenceChanged,
        onOpenChatProfileUpdated,
        onOpenChatMemberRoleUpdated,
        onOpenChatMemberBanned,
        onCurrentUserOpenChatMemberBanned,
        onOpenChatRoomClosed,
        onReconnectSyncRequested,
    });

    useEffect(() => {
        eventHandlersRef.current = {
            onMessageCreated,
            onTranslationCompleted,
            onReadUpdated,
            onMemberReadUpdated,
            onRoomMembersChanged,
            onPresenceChanged,
            onOpenChatProfileUpdated,
            onOpenChatMemberRoleUpdated,
            onOpenChatMemberBanned,
            onCurrentUserOpenChatMemberBanned,
            onOpenChatRoomClosed,
            onReconnectSyncRequested,
        };
    }, [
        onMemberReadUpdated,
        onRoomMembersChanged,
        onPresenceChanged,
        onMessageCreated,
        onOpenChatMemberBanned,
        onCurrentUserOpenChatMemberBanned,
        onOpenChatMemberRoleUpdated,
        onOpenChatProfileUpdated,
        onOpenChatRoomClosed,
        onReadUpdated,
        onReconnectSyncRequested,
        onTranslationCompleted,
    ]);

    const [rawConnectionStatus, setRawConnectionStatus] =
        useState<ChatWebSocketConnectionStatus>("IDLE");
    const [connectedConnectionKey, setConnectedConnectionKey] =
        useState<string | null>(null);
    const [isSending, setIsSending] = useState(false);
    const [sendErrorCode, setSendErrorCode] =
        useState<ChatWebSocketSendErrorCode | null>(null);

    const connectionKey = useMemo(() => {
        if (!enabled || !roomId || !accessToken || !loginSessionId) {
            return null;
        }

        return `${loginSessionId}:${roomId}:${accessToken}`;
    }, [accessToken, enabled, loginSessionId, roomId]);

    const connectionStatus = useMemo<ChatWebSocketConnectionStatus>(() => {
        if (!connectionKey) {
            return "IDLE";
        }

        if (rawConnectionStatus === "ERROR") {
            return "ERROR";
        }

        if (connectedConnectionKey !== connectionKey) {
            return "CONNECTING";
        }

        return rawConnectionStatus;
    }, [connectedConnectionKey, connectionKey, rawConnectionStatus]);

    const handleStompMessage = useCallback(
        (message: IMessage) => {
            try {
                const parsed = JSON.parse(
                    message.body,
                ) as ChatWebSocketEvent<unknown>;
                const eventType = getChatWebSocketEventType(parsed);

                if (!eventType || eventType === "chat.message.created") {
                    const chatMessage = extractChatMessageFromEvent(parsed);

                    if (!chatMessage) {
                        return;
                    }

                    eventHandlersRef.current.onMessageCreated(chatMessage);
                    return;
                }

                if (eventType === "chat.read.updated") {
                    const readUpdated = extractChatReadUpdatedEvent(parsed);

                    if (readUpdated) {
                        eventHandlersRef.current.onReadUpdated?.(readUpdated);
                    }
                    return;
                }

                if (eventType === "chat.member.read.updated") {
                    const memberReadUpdated =
                        extractChatMemberReadUpdatedEvent(parsed);

                    if (memberReadUpdated) {
                        eventHandlersRef.current.onMemberReadUpdated?.(
                            memberReadUpdated,
                        );
                    }
                    return;
                }

                if (eventType === "chat.presence.changed") {
                    const presenceChanged =
                        extractChatPresenceChangedEvent(parsed);

                    if (presenceChanged) {
                        eventHandlersRef.current.onPresenceChanged?.(
                            presenceChanged,
                        );
                    }
                    return;
                }

                if (eventType === "chat.members.changed") {
                    const membersChanged =
                        extractChatRoomMembersChangedEvent(parsed);

                    if (membersChanged) {
                        eventHandlersRef.current.onRoomMembersChanged?.(
                            membersChanged,
                        );
                    }
                    return;
                }

                if (eventType === "chat.open-profile.updated") {
                    const profileUpdated =
                        extractOpenChatProfileUpdatedEvent(parsed);

                    if (profileUpdated) {
                        eventHandlersRef.current.onOpenChatProfileUpdated?.(
                            profileUpdated,
                        );
                    }
                    return;
                }

                if (eventType === "chat.member.role.updated") {
                    const roleUpdated =
                        extractOpenChatMemberRoleUpdatedEvent(parsed);

                    if (roleUpdated) {
                        eventHandlersRef.current.onOpenChatMemberRoleUpdated?.(
                            roleUpdated,
                        );
                    }
                    return;
                }

                if (eventType === "chat.member.banned") {
                    const memberBanned =
                        extractOpenChatMemberBannedEvent(parsed);

                    if (memberBanned) {
                        eventHandlersRef.current.onOpenChatMemberBanned?.(
                            memberBanned,
                        );
                    }
                    return;
                }

                if (eventType === "chat.room.closed") {
                    const roomClosed =
                        extractOpenChatRoomClosedEvent(parsed);

                    if (roomClosed) {
                        eventHandlersRef.current.onOpenChatRoomClosed?.(
                            roomClosed,
                        );
                    }
                    return;
                }

                if (
                    eventType === "chat.translation.completed" ||
                    eventType === "chat.translation.failed"
                ) {
                    const completed = extractTranslationResultFromEvent(
                        parsed,
                        eventType === "chat.translation.failed"
                            ? "FAILED"
                            : "COMPLETED",
                    );

                    if (!completed) {
                        return;
                    }

                    eventHandlersRef.current.onTranslationCompleted?.(
                        completed.messageId,
                        completed.translation,
                    );
                }
            } catch (error) {
                console.error("Failed to parse chat websocket message", error);
            }
        },
        [],
    );

    const handlePrivateOpenChatMessage = useCallback(
        (message: IMessage) => {
            try {
                const parsed = JSON.parse(
                    message.body,
                ) as ChatWebSocketEvent<unknown>;
                const eventType = getChatWebSocketEventType(parsed);

                if (eventType !== "chat.member.banned") {
                    return;
                }

                const memberBanned =
                    extractOpenChatMemberBannedEvent(parsed);

                if (memberBanned) {
                    eventHandlersRef.current
                        .onCurrentUserOpenChatMemberBanned?.(memberBanned);
                }
            } catch (error) {
                console.error(
                    "Failed to parse private OPEN chat websocket message",
                    error,
                );
            }
        },
        [],
    );

    useEffect(() => {
        /*
         * Effect가 다시 실행될 때마다 새로운 세대를 발급한다.
         * 이전 Client의 callback은 세대가 달라지므로 무시된다.
         */
        const generation = ++connectionGenerationRef.current;

        if (!connectionKey || !accessToken) {
            clientRef.current = null;
            connectionKeyRef.current = null;
            return;
        }

        connectionKeyRef.current = connectionKey;

        /*
         * 재연결 여부와 STOMP 오류 여부는 Client별 상태다.
         * Hook 전체 Ref로 공유하면 이전 Client의 상태가
         * 새 Client에 영향을 줄 수 있으므로 지역 변수로 관리한다.
         */
        let hasConnectedOnce = false;
        let stoppedByStompError = false;
        let stoppedForSession = false;
        let connectedAccessToken: string | null = null;
        const sessionLookupAbort = new AbortController();
        let sessionLookupFailures = 0;
        let retryTimer: ReturnType<typeof setTimeout> | null = null;

        const cancelSessionRetry = () => {
            if (retryTimer !== null) clearTimeout(retryTimer);
            retryTimer = null;
        };

        const isCurrentConnection = () =>
            !stoppedForSession &&
            connectionGenerationRef.current === generation &&
            connectionKeyRef.current === connectionKey;

        const stopForSession = () => {
            if (!isCurrentConnection()) return;
            pendingSend.current?.finish(false);
            setRawConnectionStatus("ERROR");
            stoppedForSession = true;
            cancelSessionRetry();
            sessionLookupAbort.abort();
            connectedAccessToken = null;
            client.connectHeaders = {};
            client.reconnectDelay = 0;
            if (clientRef.current === client) clientRef.current = null;
            void client.deactivate();
        };

        const retrySessionLookup = () => {
            if (!isCurrentConnection()) return;
            connectedAccessToken = null;
            client.connectHeaders = {};
            setRawConnectionStatus("CONNECTING");
            const delay = Math.min(3000 * 2 ** Math.min(sessionLookupFailures++, 4), 30_000);

            // deactivate가 완료되기 전에 activate하면 기존 연결 시도가 살아날 수 있다.
            void client.deactivate().catch(() => { }).then(() => {
                if (!isCurrentConnection()) return;
                cancelSessionRetry();
                retryTimer = setTimeout(() => {
                    retryTimer = null;
                    if (isCurrentConnection()) client.activate();
                }, delay);
            });
        };

        const client = new Client({
            brokerURL: getChatWebSocketUrl(),
            beforeConnect: async () => {
                // 매 CONNECT 전에 갱신한 세션을 조회하고 로그아웃·계정 변경 뒤 늦은 결과를 폐기한다.
                if (!isCurrentConnection()) return;
                try {
                    const currentSession = await getChatWebSocketSession({
                        isCurrent: isCurrentConnection, signal: sessionLookupAbort.signal,
                    });
                    if (!isCurrentConnection()) return;
                    if (!currentSession
                        || currentSession.loginSessionId !== loginSessionId
                        || isTerminalAuthError(currentSession.error)) {
                        stopForSession();
                        return;
                    }

                    const expires = currentSession.user?.accessTokenExpires;
                    if (!currentSession.accessToken || typeof expires !== "number"
                        || !Number.isFinite(expires) || expires <= Date.now()) {
                        // 일시적인 갱신 장애일 때 만료 토큰을 보내지 않고 지연 후 다시 조회한다.
                        if (isTemporaryAuthError(currentSession.error)) retrySessionLookup();
                        else stopForSession();
                        return;
                    }

                    connectedAccessToken = currentSession.accessToken;
                    client.connectHeaders = { Authorization: `Bearer ${connectedAccessToken}` };
                    sessionLookupFailures = 0;
                    setRawConnectionStatus("CONNECTING");
                } catch {
                    retrySessionLookup();
                }
            },
            reconnectDelay: 3000,
            heartbeatIncoming: 10000,
            heartbeatOutgoing: 10000,
            // STOMP debug frame에는 Authorization이 포함될 수 있으므로 원문을 기록하지 않는다.
            debug: () => { },

            onConnect: () => {
                if (!isCurrentConnection() || !connectedAccessToken) {
                    return;
                }

                const shouldSyncAfterReconnect = hasConnectedOnce;

                hasConnectedOnce = true;

                setConnectedConnectionKey(connectionKey);
                setRawConnectionStatus("CONNECTED");

                client.subscribe(
                    `/topic/chat/rooms/${roomId}`,
                    (message) => { if (isCurrentConnection()) handleStompMessage(message); },
                    {
                        Authorization: `Bearer ${connectedAccessToken}`,
                    },
                );

                client.subscribe(
                    "/user/queue/chat/read",
                    (message) => { if (isCurrentConnection()) handleStompMessage(message); },
                    {
                        Authorization: `Bearer ${connectedAccessToken}`,
                    },
                );

                // 사용자 오류에는 요청 ID가 없으므로 초안을 남기고 자동으로 재발행하지 않는다.
                client.subscribe(
                    "/user/queue/errors",
                    () => {
                        if (isCurrentConnection()) pendingSend.current?.finish(false);
                    },
                    { Authorization: `Bearer ${connectedAccessToken}` },
                );

                if (openChatEventsEnabled) {
                    client.subscribe(
                        `/user/queue/chat/open-rooms/${roomId}`,
                        (message) => { if (isCurrentConnection()) handlePrivateOpenChatMessage(message); },
                        {
                            Authorization: `Bearer ${connectedAccessToken}`,
                        },
                    );
                }

                if (shouldSyncAfterReconnect) {
                    void eventHandlersRef.current
                        .onReconnectSyncRequested?.();
                }
            },

            // CHAT은 저장 완료 후에만 해당 SEND의 receipt를 돌려준다. 이전 연결·다른 요청은 무시한다.
            onUnhandledReceipt: (frame) => {
                const pending = pendingSend.current;
                if (isCurrentConnection() && pending && frame.headers["receipt-id"] === pending.receipt) {
                    pending.finish(true);
                }
            },

            onDisconnect: () => {
                if (!isCurrentConnection()) {
                    return;
                }

                pendingSend.current?.finish(false);
                setRawConnectionStatus("DISCONNECTED");
            },

            onStompError: () => {
                if (!isCurrentConnection()) {
                    return;
                }

                console.error("Chat websocket STOMP request was rejected.");

                stoppedByStompError = true;

                /*
                 * 서버가 STOMP ERROR를 명시적으로 반환한 경우에는
                 * 같은 요청을 반복하지 않도록 현재 Client의
                 * 자동 재연결을 중지한다.
                 */
                stopForSession();
            },

            onWebSocketError: (event) => {
                if (!isCurrentConnection()) {
                    return;
                }

                pendingSend.current?.finish(false);
                console.error(
                    "Chat websocket error.",
                    event,
                );

                setRawConnectionStatus("ERROR");
            },

            onWebSocketClose: () => {
                /*
                 * 이전 Client가 늦게 종료되더라도
                 * 현재 Client의 CONNECTED 상태를 덮어쓰지 않는다.
                 */
                if (!isCurrentConnection()) {
                    return;
                }

                pendingSend.current?.finish(false);
                if (stoppedByStompError) {
                    setRawConnectionStatus("ERROR");
                    return;
                }

                setRawConnectionStatus("DISCONNECTED");
            },
        });

        // NextAuth의 세션 삭제 응답보다 먼저 로그아웃 의사를 반영한다.
        if (typeof window !== "undefined") {
            window.addEventListener(AUTH_SIGN_OUT_STARTED_EVENT, stopForSession);
            window.addEventListener(AUTH_UNAUTHORIZED_EVENT, stopForSession);
        }

        clientRef.current = client;
        client.activate();

        return () => {
            cancelSessionRetry();
            sessionLookupAbort.abort();
            if (typeof window !== "undefined") {
                window.removeEventListener(AUTH_SIGN_OUT_STARTED_EVENT, stopForSession);
                window.removeEventListener(AUTH_UNAUTHORIZED_EVENT, stopForSession);
            }
            /*
             * deactivate()를 호출하기 전에 현재 세대를 무효화한다.
             * deactivate 과정에서 onDisconnect/onWebSocketClose가
             * 늦게 호출되어도 상태를 변경하지 못한다.
             */
            if (connectionGenerationRef.current === generation) {
                connectionGenerationRef.current += 1;
                connectionKeyRef.current = null;
            }

            if (clientRef.current === client) {
                pendingSend.current?.finish(false);
                clientRef.current = null;
            }

            void client.deactivate();
        };
    }, [
        accessToken,
        connectionKey,
        handlePrivateOpenChatMessage,
        handleStompMessage,
        loginSessionId,
        openChatEventsEnabled,
        roomId,
    ]);

    // 동시에 한 건만 보낸다. publish가 끝나도 서버 저장 확인이 올 때까지 원문을 유지한다.
    const sendMessage = useCallback(
        async (content: string) => {
            const client = clientRef.current;
            const trimmedContent = chatMessageBody(content);

            if (!trimmedContent || pendingSend.current) {
                return false;
            }

            if (!client || !client.connected || !accessToken) {
                setSendErrorCode("NOT_CONNECTED");
                return false;
            }

            const authorization = client.connectHeaders.Authorization;
            if (!authorization) {
                setSendErrorCode("NOT_CONNECTED");
                return false;
            }

            setIsSending(true);
            setSendErrorCode(null);

            const receipt = `chat-${roomId}-${connectionGenerationRef.current}-${++sendSequence.current}`;
            return new Promise<boolean>((resolve) => {
                // 제한 시간·연결 종료·서버 응답 중 최초 한 번만 이 전송을 완료할 수 있다.
                const finish = (confirmed: boolean) => {
                    if (pendingSend.current?.receipt !== receipt) return;
                    clearTimeout(timeout);
                    pendingSend.current = null;
                    setIsSending(false);
                    setSendErrorCode(confirmed ? null : "SEND_UNCONFIRMED");
                    resolve(confirmed);
                };
                const timeout = setTimeout(() => finish(false), 15_000);
                pendingSend.current = { receipt, finish };

                // 동기적으로 응답이 돌아오는 경우에도 확인을 놓치지 않도록 대기를 먼저 등록한다.
                try {
                    client.publish({
                        destination: `/app/chat/rooms/${roomId}/messages`,
                        headers: { Authorization: authorization, receipt },
                        body: JSON.stringify({ content: trimmedContent }),
                    });
                } catch {
                    finish(false);
                }
            });
        },
        [accessToken, roomId],
    );

    return {
        connectionStatus,
        isConnected: connectionStatus === "CONNECTED",
        isSending,
        sendErrorCode,
        sendMessage,
    };
};
