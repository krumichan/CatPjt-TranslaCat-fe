import { expect, test } from "../fixtures/mock-test";
import { fulfillApiJson, mockCommonPageDependencies, mockIdleWebSocket } from "../support/api-mocks";
import { mockChatRoomBase } from "../support/chat-mocks";
import { makeRoomListItem, responseDto } from "../support/mock-data";

test("ROOM-DIRECTORY-01 PC 방 이동과 모바일 전환에서 같은 대화 입력창을 유지한다", async ({ page }) => {
    // 준비: 실제 허브와 공용 알림의 방 목록 API에 같은 두 방을 제공한다.
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockCommonPageDependencies(page);
    await mockIdleWebSocket(page);
    await mockChatRoomBase(page);
    const rooms = [
        makeRoomListItem({ id: 501, roomType: "GROUP", sourceType: "MANUAL", name: "Alpha", memberCount: 3 }),
        makeRoomListItem({
            id: 502, roomType: "GROUP", sourceType: "MANUAL", name: "Beta", memberCount: 4, unreadCount: 3,
        }),
    ];
    await page.route("**/chat/rooms", (route) => fulfillApiJson(route, responseDto({ chatRooms: rooms })));

    // 실행: 모의 대화의 현재 방과 서버 미확인 개수를 구분한 후 다른 방을 연다.
    await page.goto("/chat/rooms/501");
    const directory = page.getByTestId("chat-room-directory");
    const selected = directory.locator('[aria-current="page"]');
    await expect(selected).toContainText("Alpha");
    await expect(directory.getByTestId("chat-room-unread-badge-502")).toHaveText("3");
    await directory.getByRole("link", { name: /Beta/ }).click();
    await expect(page).toHaveURL(/\/chat\/rooms\/502(?:\?.*)?$/);
    await expect(selected).toContainText("Beta");

    // 검증: 화면 폭 변경만으로 대화나 입력 초안이 초기화되지 않아야 한다.
    const input = page.getByTestId("chat-room-shell").locator("textarea");
    await input.fill("draft");
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(directory).toHaveCount(0);
    await expect(input).toHaveValue("draft");
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(selected).toContainText("Beta");
    await expect(input).toHaveValue("draft");
});
