import type { Page, Route } from "@playwright/test";

import type { ChatRoom } from "@/types/chat";

import { fulfillApiJson } from "./api-mocks";
import {
    makeDefaultLanguageSettings,
    makeLanguageSettings,
    makeRoom,
    responseDto,
} from "./mock-data";

// Legacy raw room responses may omit a display name. Other fields follow the
// shared DTO, including optional myRole and directPartner.
type MockChatRoom = Omit<ChatRoom, "name"> & { name: string | null };

type MockChatRoomBaseOptions = {
    room?: MockChatRoom;
    messages?: unknown[];
    hasNext?: boolean;
    nextCursorId?: number | null;
    languageSettings?: ReturnType<typeof makeLanguageSettings>;
    defaultLanguageSettings?: ReturnType<typeof makeDefaultLanguageSettings>;
};

// 채팅방 경로의 숫자 식별자를 반환하고 일치하는 구간이 없으면 fixture의 기본 방을 사용한다.
function getRoomIdFromPath(url: string, fallbackRoomId: number): number {
    const pathname = new URL(url).pathname;
    const match = pathname.match(/\/chat\/rooms\/(\d+)/);
    return match ? Number(match[1]) : fallbackRoomId;
}

// 모의 라우트의 요청 본문을 읽는다. 본문이 없거나 잘못된 JSON이면 병합할 값이 없다고 간주한다.
function readRequestJson(route: Route): Record<string, unknown> {
    const raw = route.request().postData();

    if (!raw) {
        return {};
    }

    try {
        return JSON.parse(raw) as Record<string, unknown>;
    } catch {
        return {};
    }
}

/** 지정 Playwright 페이지에 계정 기본 언어와 방 언어의 모의 응답을 설치한다. 지원하지 않는 메서드는 다음 라우트에 넘긴다. */
export async function mockChatLanguageSettings(
    page: Page,
    {
        roomId = 501,
        languageSettings,
        defaultLanguageSettings = makeDefaultLanguageSettings(),
    }: {
        roomId?: number;
        languageSettings?: ReturnType<typeof makeLanguageSettings>;
        defaultLanguageSettings?: ReturnType<typeof makeDefaultLanguageSettings>;
    } = {},
): Promise<void> {
    const roomLanguageSettings =
        languageSettings ?? makeLanguageSettings({ chatRoomId: roomId });


    // 전체 기본값과 방 설정의 경로를 분리해 테스트에서 설정 출처를 구분할 수 있게 한다.
    await page.route(/.*\/users\/me\/chat-language-settings$/, (route) => {
        const method = route.request().method();

        if (method !== "GET" && method !== "PATCH") {
            return route.fallback();
        }

        const body = method === "PATCH" ? readRequestJson(route) : {};

        return fulfillApiJson(
            route,
            responseDto({
                ...defaultLanguageSettings,
                ...body,
            }),
        );
    });

    await page.route(
        /.*\/chat\/rooms\/\d+\/(?:language-settings|members\/me\/language)$/,
        (route) => {
            const method = route.request().method();

            if (method !== "GET" && method !== "PATCH" && method !== "DELETE") {
                return route.fallback();
            }

            const requestedRoomId = getRoomIdFromPath(
                route.request().url(),
                roomId,
            );

            // 방 재정의를 지운 응답은 PATCH 본문을 병합하기 전에 기본 설정 출처로 분기한다.
            if (method === "DELETE") {
                return fulfillApiJson(
                    route,
                    responseDto({
                        ...roomLanguageSettings,
                        chatRoomId: requestedRoomId,
                        roomLanguageSettingApplied: false,
                        source: "DEFAULT",
                    }),
                );
            }

            const body = method === "PATCH" ? readRequestJson(route) : {};

            return fulfillApiJson(
                route,
                responseDto({
                    ...roomLanguageSettings,
                    chatRoomId: requestedRoomId,
                    source: "ROOM_OVERRIDE",
                    roomLanguageSettingApplied: true,
                    ...body,
                }),
            );
        },
    );
}

/** 방 상세·언어·읽음 상태와 메시지 페이지의 공통 모의 응답을 설치한다. fixture의 방과 목록으로 초기 상태를 구성한다. */
export async function mockChatRoomBase(
    page: Page,
    {
        room = makeRoom(),
        messages = [],
        hasNext = false,
        nextCursorId = null,
        languageSettings,
        defaultLanguageSettings = makeDefaultLanguageSettings(),
    }: MockChatRoomBaseOptions = {},
): Promise<void> {
    const roomId = room.id;
    const roomLanguageSettings =
        languageSettings ?? makeLanguageSettings({ chatRoomId: roomId });

    // 방 ID를 확정한 후 상세와 언어 응답이 매칭되게 같은 기본 ID를 넘긴다.
    await mockChatLanguageSettings(page, {
        roomId,
        languageSettings: roomLanguageSettings,
        defaultLanguageSettings,
    });

    await page.route(/.*\/chat\/rooms\/\d+$/, (route) => {
        if (route.request().method() !== "GET") {
            return route.fallback();
        }

        const requestedRoomId = getRoomIdFromPath(route.request().url(), roomId);

        return fulfillApiJson(
            route,
            responseDto({
                ...room,
                id: requestedRoomId,
            }),
        );
    });


    // 읽음 응답은 요청 커서를 되돌려 주고 메시지 목록 응답과 분리한다.
    await page.route(/.*\/chat\/rooms\/\d+\/read$/, (route) => {
        if (route.request().method() !== "PATCH") {
            return route.fallback();
        }

        const requestedRoomId = getRoomIdFromPath(
            route.request().url(),
            roomId,
        );
        const body = readRequestJson(route);
        const lastReadMessageId =
            typeof body.lastReadMessageId === "number"
                ? body.lastReadMessageId
                : 0;

        return fulfillApiJson(
            route,
            responseDto({
                chatRoomId: requestedRoomId,
                lastReadMessageId,
                lastReadAt: new Date().toISOString(),
                unreadCount: 0,
            }),
        );
    });

    await page.route(/.*\/chat\/rooms\/\d+\/messages(?:\?.*)?$/, (route) => {
        if (route.request().method() !== "GET") {
            return route.fallback();
        }

        return fulfillApiJson(
            route,
            responseDto({
                messages,
                hasNext,
                nextCursorId,
            }),
        );
    });

    await page.route(/.*\/chat\/rooms\/\d+\/messages\/anchor(?:\?.*)?$/, (route) => {
        if (route.request().method() !== "GET") {
            return route.fallback();
        }

        const url = new URL(route.request().url());
        const anchorMessageId = Number(
            url.searchParams.get("anchorMessageId") ?? 0,
        );

        return fulfillApiJson(
            route,
            responseDto({
                messages,
                anchorMessageId,
                previousCursorId: null,
                hasPrevious: false,
                nextCursorId: null,
                hasNext: false,
            }),
        );
    });

    await page.route(/.*\/chat\/rooms\/\d+\/messages\/after(?:\?.*)?$/, (route) => {
        if (route.request().method() !== "GET") {
            return route.fallback();
        }

        return fulfillApiJson(
            route,
            responseDto({
                messages: [],
                hasNext: false,
                nextCursorId: null,
            }),
        );
    });
}
