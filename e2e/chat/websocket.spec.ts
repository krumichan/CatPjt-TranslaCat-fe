import { expect, test } from "../fixtures/mock-test";
import type { WebSocketRoute } from "@playwright/test";
import { mockCommonPageDependencies } from "../support/api-mocks";
import { mockChatRoomBase } from "../support/chat-mocks";
import { makeMessage } from "../support/mock-data";
import { mockStompBroker, sendStompJson } from "../support/stomp-mock";
import { TEST_USERS } from "../support/test-users";

// 브라우저 기본 언어에 관계없이 한국어 입력창과 송신 안내를 검증한다.
test.use({ locale: "ko-KR" });

test.describe("STOMP WebSocket", () => {
    test.beforeEach(async ({ page }) => {
        await mockCommonPageDependencies(page);
    });

    test("WS-01 STOMP 연결 성공 상태를 표시한다", async ({ page }) => {
        await mockStompBroker(page);
        await mockChatRoomBase(page);
        await page.goto("/chat/rooms/501");
        await expect(page.getByText(/WS:\s*CONNECTED/i)).toBeVisible();
    });

    test("WS-02 chat.message.created 이벤트를 화면에 반영한다", async ({ page }) => {
        let socket: WebSocketRoute | null = null;
        await mockStompBroker(page, {
            onSocket: (nextSocket) => {
                socket = nextSocket;
            },
        });
        await mockChatRoomBase(page);

        await page.goto("/chat/rooms/501");
        await expect(page.getByText(/WS:\s*CONNECTED/i)).toBeVisible();
        expect(socket).not.toBeNull();

        sendStompJson(socket!, "/topic/chat/rooms/501", {
            eventType: "chat.message.created",
            payload: makeMessage({
                id: 99,
                sender: TEST_USERS.B,
                content: "웹소켓 수신 메시지",
            }),
        });

        await expect(page.getByText("웹소켓 수신 메시지")).toBeVisible();
    });

    test("WS-03 연결 상태에서 SEND frame body를 검증한다", async ({ page }) => {
        let destination = "";
        let body = "";

        await mockStompBroker(page, {
            onSend: (nextDestination, nextBody) => {
                destination = nextDestination;
                body = nextBody.replace(/\0+$/g, "");
            },
        });
        await mockChatRoomBase(page);

        await page.goto("/chat/rooms/501");
        await expect(page.getByText(/WS:\s*CONNECTED/i)).toBeVisible();
        await page
            .getByPlaceholder("메시지를 입력하세요")
            .fill("STOMP SEND TEST");
        await page
            .getByRole("button", { name: "메시지 전송" })
            .click();

        await expect.poll(() => destination).toBe(
            "/app/chat/rooms/501/messages",
        );
        expect(JSON.parse(body)).toEqual({ content: "STOMP SEND TEST" });
        await expect(page.getByPlaceholder("메시지를 입력하세요")).toHaveValue("");
    });

    // 조합 확정이나 길이 초과로 원문을 잃지 않고 저장 확인에 실패하면 재전송도 보류한다.
    test("WS-04 IME·길이 제한·서버 거절 시 원문과 대기 상태를 보존한다", async ({ page }) => {
        const requests: string[] = [];
        const broker = await mockStompBroker(page, {
            confirmSend: false,
            onSend: (_destination, body) => { requests.push(body); },
        });
        await mockChatRoomBase(page);
        await page.goto("/chat/rooms/501");
        await expect.poll(() => broker.hasSubscriber("/user/queue/errors")).toBe(true);

        // 일본어 조합 중 Enter와 5,001자 붙여넣기는 SEND 요청을 만들지 않는다.
        const draft = page.getByPlaceholder("메시지를 입력하세요");
        await draft.fill("変換");
        await draft.dispatchEvent("keydown", { key: "Enter", isComposing: true });
        await draft.fill("あ".repeat(5001));
        await draft.press("Enter");
        await expect(draft).toHaveValue("あ".repeat(5001));
        await expect(page.getByRole("button", { name: "메시지 전송" })).toBeDisabled();
        expect(requests).toHaveLength(0);

        // 서버 확인 대기 중에도 본문은 남고, 오류를 받으면 자동 발행 없이 편집을 다시 허용한다.
        await draft.fill("가".repeat(5000));
        await draft.press("Enter");
        await expect.poll(() => requests.length).toBe(1);
        await expect(draft).toHaveValue("가".repeat(5000));
        broker.sendJsonToSubscribers("/user/queue/errors", { code: "CHAT_WEBSOCKET_BUSINESS_ERROR" });
        await expect(draft).toBeEditable();
        await draft.press("Enter");
        await expect(draft).toHaveValue("가".repeat(5000));
        expect(requests).toHaveLength(1);
    });
});
