import { test, expect } from "@playwright/test";
import { installMockAuthCookie } from "../fixtures/mock-test";
import { mockCommonPageDependencies, mockIdleWebSocket } from "../support/api-mocks";
import { TEST_USERS } from "../support/test-users";

// 최근 서비스가 비어 있는 시점과 저장 기록을 복원한 시점의 배치를 함께 확인한다.
for (const theme of ["light", "dark"] as const) for (const width of [390, 1280]) {
    test(`최근 서비스와 조작부 ${theme} ${width}`, async ({ page, context }) => {
        await page.setViewportSize({width,height:844});
        await page.emulateMedia({colorScheme:theme});
        await installMockAuthCookie(context,"USER");
        await mockCommonPageDependencies(page,TEST_USERS.A,"USER");
        await mockIdleWebSocket(page);
        await page.goto("/ja");
        const recent = page.getByTestId("recent-services");
        await expect(page.getByTestId("service-home")).toBeVisible();
        await expect(recent).toHaveCount(0);

        // 테스트 사용자에게 실제로 허용된 세 개의 경로만 로컬 기록에 넣는다.
        await page.evaluate((id)=>{
            localStorage.setItem("tc:home:1:"+id,JSON.stringify({recent:["listening","cameraTranslation","voice"]}));
        },TEST_USERS.A.publicId);
        await page.reload();
        await expect(recent.locator("a")).toHaveCount(3);
        const rect = await recent.boundingBox();
        const next = await page.getByTestId("home-feature-heading").boundingBox();
        expect(rect!.y+rect!.height).toBeLessThanOrEqual(next!.y);

        const order = await recent.locator("a").evaluateAll((links) =>
            links.map((item) => item.getAttribute("href")),
        );
        expect(order).toEqual(["/ja/listening", "/ja/camera-translation", "/ja/voice"]);

        // 실제 세션 시작은 누르지 않고 언어 선택창만 연다.
        await recent.locator("a").last().click();
        await expect(page.locator(".b-voice")).toBeVisible();
        await page.evaluate(()=>document.fonts.ready.then(()=>undefined));
        const start = await page.locator(".b-voice-start button").last().boundingBox();
        expect(start!.y + start!.height).toBeLessThanOrEqual(844);

        await page.locator("#voice-processing-mode").click();
        await expect(page.locator(".b-surface")).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(page.locator(".b-surface")).toHaveCount(0);
    });
}
