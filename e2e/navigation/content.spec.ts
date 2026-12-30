import { expect, test } from "../fixtures/mock-test";
import { mockCommonPageDependencies, mockIdleWebSocket } from "../support/api-mocks";

// 서비스 선택과 직접 진입의 노출 조건을 함께 확인한다.
test("Content 노출 설정에 따라 메뉴와 직접 진입이 함께 바뀐다", async ({ page }) => {
    await mockCommonPageDependencies(page);
    await mockIdleWebSocket(page);
    await page.goto("/ko");
    const card = page.getByTestId("service-card-content");
    const sidebar = page.getByTestId("app-sidebar").getByRole("link", { name: "텍스트 번역" });

    if (process.env.NEXT_PUBLIC_CONTENT_ENABLED !== "true") {
        await expect(card).toHaveCount(0);
        await expect(sidebar).toHaveCount(0);
        await page.goto("/ko/content");
        await expect(page.getByRole("textbox", { name: "원문" })).toHaveCount(0);
        return;
    }

    await expect(sidebar).toHaveAttribute("href", /\/content$/);
    await card.click();
    await expect(page.getByRole("textbox", { name: "원문" })).toBeVisible();
});

// 확정 미실행 구간만 단독 요청한다. 응답 유실 후 새 키로 전체를 보내지 않는다.
test("Content 부분 재번역과 응답 유실 차단", async ({ page, context }) => {
    test.skip(process.env.NEXT_PUBLIC_CONTENT_ENABLED !== "true", "Content 활성화 환경에서 확인");
    await mockCommonPageDependencies(page);
    await mockIdleWebSocket(page);
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const requests: string[] = [];
    const keys = new Set<string>();
    await page.route("**/api/v1/content/translations", async route => {
        const request = route.request();
        const key = request.headers()["idempotency-key"];
        expect(key).toMatch(/^[0-9a-f-]{36}$/);
        keys.add(key);
        requests.push(request.postDataJSON().text);
        const base = { requestId: key, detectedLanguage: "en", warnings: [] };
        if (requests.length === 1) {
            await route.fulfill({ json: {
                ...base, status: "partial", segments: [
                    { id: "p001", start: 0, end: 3, state: "translated", translation: "하나", error: null },
                    { id: "p002", start: 5, end: 8, state: "failed", translation: null, error: "TEMPORARILY_UNAVAILABLE" },
                ],
            } });
        } else if (requests.length === 2) {
            await route.fulfill({ json: {
                ...base, status: "complete", segments: [
                    { id: "p001", start: 0, end: 3, state: "translated", translation: "둘", error: null },
                ],
            } });
        } else {
            await route.abort();
        }
    });

    // 두 번째 구간의 임시 ID를 복원하고 원래 공백으로 합쳐 복사한다.
    await page.goto("/ko/content");
    const area = page.getByRole("textbox", { name: "원문" });
    const copy = page.getByRole("button", { name: "전체 복사" });
    await area.fill("one\n\ntwo");
    await expect(page.getByRole("button", { name: "번역하기" })).toBeEnabled();
    expect(requests).toHaveLength(0);
    await area.press("Control+Enter");
    await expect(copy).toBeDisabled();
    await page.getByRole("button", { name: "이 구간만 다시 번역" }).click();
    await copy.click();
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe("하나\n\n둘");

    // 유실된 요청은 키보드에서도 재전송할 수 없다.
    await page.getByRole("button", { name: "전체 지우기" }).click();
    await area.fill("another");
    await area.press("Control+Enter");
    await expect(page.getByText(/처리 여부가 확인되지 않아/)).toBeVisible();
    await expect(page.getByRole("button", { name: "번역하기" })).toBeDisabled();
    await area.press("Control+Enter");
    expect(requests).toEqual(["one\n\ntwo", "two", "another"]);
    expect(keys.size).toBe(3);
});
