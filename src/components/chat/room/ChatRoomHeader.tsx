"use client";

import { getRoomTypeTranslationKey, getSourceTypeTranslationKey } from "@/utils/chat/chatRoomTypeLabel";

import { ChevronLeft, Languages, Loader2, MoreVertical, Users } from "lucide-react";
import { useTranslations } from "next-intl";

import { ChatPresenceIndicator } from "@/components/chat/common/ChatPresenceIndicator";
import { ChatRoomAvatar } from "@/components/chat/common/ChatRoomAvatar";
import { Link } from "@/navigation";
import type { ChatLanguageSettings, ChatRoom } from "@/types/chat";
import type { ChatWebSocketConnectionStatus } from "@/types/chatWebSocket";
import { resolveChatRoomDisplay } from "@/utils/chatRoomDisplay";

interface ChatRoomHeaderProps {
    room: ChatRoom;
    connectionStatus?: ChatWebSocketConnectionStatus;
    languageSettings?: ChatLanguageSettings | null;
    isLanguageSettingsLoading?: boolean;
    languageSettingsLoadErrorCode?: string | null;
    onOpenLanguageSettings?: () => void;
    onOpenPartnerProfile?: () => void;
    onOpenRoomMenu?: () => void;
}

// 확인된 WebSocket 상태의 진단 라벨을 돌려준다. 상태가 아직 없으면 라벨을 숨긴다.
function getConnectionStatusLabel(
    connectionStatus?: ChatWebSocketConnectionStatus,
) {
    switch (connectionStatus) {
        case "CONNECTED":
            return "WS: CONNECTED";
        case "CONNECTING":
            return "WS: CONNECTING";
        case "DISCONNECTED":
            return "WS: DISCONNECTED";
        case "ERROR":
            return "WS: ERROR";
        case "IDLE":
            return "WS: IDLE";
        default:
            return null;
    }
}

// 현재 언어 설정을 우선해 방향을 표시한다. 어느 한쪽도 정할 수 없으면 표시할 라벨이 없다.
function resolveLanguageLabel(
    room: ChatRoom,
    languageSettings?: ChatLanguageSettings | null,
) {
    // 각 방향의 설정이 비어 있으면 방에 이미 저장된 기본 값을 사용한다.
    const originalLanguageCode =
        languageSettings?.originalLanguageCode ??
        room.originalLanguageCode;

    const translationLanguageCode =
        languageSettings?.translationLanguageCode ??
        room.translationLanguageCode;

    if (
        !originalLanguageCode ||
        !translationLanguageCode
    ) {
        return null;
    }

    return `${originalLanguageCode.toUpperCase()} → ${translationLanguageCode.toUpperCase()}`;
}

/** 방의 신원, 연결과 번역 언어 상태를 보여 준다. 권한이 필요한 UI 동작은 전달받은 콜백으로 연결한다. */
export function ChatRoomHeader({
    room,
    connectionStatus,
    languageSettings,
    isLanguageSettingsLoading = false,
    languageSettingsLoadErrorCode = null,
    onOpenLanguageSettings,
    onOpenPartnerProfile,
    onOpenRoomMenu,
}: ChatRoomHeaderProps) {
    const t = useTranslations("ChatRoom");
    const connectionStatusLabel =
        getConnectionStatusLabel(connectionStatus);

    const display = resolveChatRoomDisplay(room, {
        friendDirectTitle: t(
            "header.friendDirectTitle",
        ),
        untitledTitle: t("header.untitledRoom", {
            id: room.id,
        }),
    });

    // 화면 상태 표시에 쓸 기본 라벨을 준비한다. 로딩·오류가 있으면 해당 안내가 먼저 보인다.
    const languageLabel = resolveLanguageLabel(
        room,
        languageSettings,
    );

    // 상대 정보가 있는 직접 채팅에서만 프로필 열기 버튼에 읽기 가능한 이름을 제공한다.
    const partnerProfileButtonLabel =
        room.directPartner
            ? t("header.openPartnerProfile", {
                nickname:
                    room.directPartner.displayName,
            })
            : null;

    return (
        <header
            data-testid="chat-room-header"
            className="flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-3 dark:border-slate-800 dark:bg-slate-900 sm:gap-3 sm:px-4"
        >
            <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
                <Link
                    href="/chat"
                    aria-label={t("header.backToList")}
                    data-testid="chat-room-back-button"
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-500 transition hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                >
                    <ChevronLeft
                        className="h-5 w-5"
                        aria-hidden="true"
                    />
                </Link>

                {display.isFriendDirectRoom &&
                    (room.directPartner ? (
                        <button
                            type="button"
                            onClick={() =>
                                onOpenPartnerProfile?.()
                            }
                            disabled={
                                !onOpenPartnerProfile
                            }
                            aria-label={
                                partnerProfileButtonLabel ??
                                undefined
                            }
                            data-testid="chat-partner-profile-button"
                            className="relative shrink-0 cursor-pointer rounded-xl transition hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white disabled:cursor-default disabled:opacity-70 dark:focus-visible:ring-offset-slate-900"
                        >
                            <ChatRoomAvatar
                                profileImageUrl={
                                    display.profileImageUrl
                                }
                                alt={display.title}
                            />
                            <ChatPresenceIndicator
                                online={room.directPartner.online}
                                testId="chat-direct-partner-presence"
                                className="absolute bottom-0 right-0 h-3 w-3"
                            />
                        </button>
                    ) : (
                        <ChatRoomAvatar
                            profileImageUrl={
                                display.profileImageUrl
                            }
                            alt={display.title}
                        />
                    ))}

                <div className="min-w-0">
                    <h1 className="truncate text-base font-semibold text-slate-900 dark:text-slate-100">
                        {display.title}
                    </h1>

                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1">
                            <Users
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                            />
                            {t("header.roomId", {
                                id: room.id,
                            })}{" "}
                            ·{" "}
                            {t(
                                `header.${getRoomTypeTranslationKey(room.roomType)}`,
                            )}{" "}
                            ·{" "}
                            {t(
                                `header.${getSourceTypeTranslationKey(room.sourceType)}`,
                            )}{" "}
                            ·{" "}
                            {t("header.members", {
                                count: room.memberCount,
                            })}
                        </span>

                        {connectionStatusLabel && (
                            <span data-testid="chat-websocket-status">
                                {connectionStatusLabel}
                            </span>
                        )}

                        <span className="inline-flex items-center gap-1">
                            <Languages
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                            />

                            {isLanguageSettingsLoading ? (
                                <>
                                    <Loader2
                                        className="h-3.5 w-3.5 animate-spin"
                                        aria-hidden="true"
                                    />
                                    {t(
                                        "header.language.loading",
                                    )}
                                </>
                            ) : languageSettingsLoadErrorCode ? (
                                t(
                                    "header.language.error",
                                )
                            ) : (
                                (languageLabel ?? "-")
                            )}
                        </span>
                    </div>
                </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
                <button
                    type="button"
                    data-testid="chat-language-settings-button"
                    onClick={onOpenLanguageSettings}
                    disabled={!onOpenLanguageSettings}
                    className="rounded-xl border border-slate-200 px-2.5 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 sm:px-3 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                    <Languages
                        className="mr-1 inline h-4 w-4"
                        aria-hidden="true"
                    />
                    <span className="hidden sm:inline">
                        {t("header.language.button")}
                    </span>
                </button>

                <button
                    type="button"
                    data-testid="chat-room-menu-button"
                    onClick={onOpenRoomMenu}
                    disabled={!onOpenRoomMenu}
                    aria-label={t("header.openRoomMenu")}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-500 transition hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                >
                    <MoreVertical
                        className="h-5 w-5"
                        aria-hidden="true"
                    />
                </button>
            </div>
        </header>
    );
}
