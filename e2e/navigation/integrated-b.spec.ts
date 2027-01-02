import { expect, installMockAuthCookie, test } from "../fixtures/mock-test";
import { mockCommonPageDependencies, mockIdleWebSocket } from "../support/api-mocks";
import { TEST_USERS } from "../support/test-users";

for (const locale of ["ko", "ja", "en", "learning"]) {
    test(`홈 바로가기와 모바일 탐색의 화면 경계 및 권한 - ${locale}`, async ({ page, context }) => {
        // 준비한 계정과 모의 응답으로만 접근한다.
        await installMockAuthCookie(context, "USER");
        await mockCommonPageDependencies(page, TEST_USERS.A, "USER");
        await mockIdleWebSocket(page);
        await page.goto(`/${locale}`);

        // 좁은 화면과 사이드바 전환점 양쪽에서 링크가 잘리지 않아야 한다.
        const home = page.getByTestId("service-home");
        await expect(home).toBeVisible();
        await expect(home.getByTestId("service-card-content")).toHaveCount(0);
        await expect(home.getByTestId("service-card-novel")).toHaveCount(0);
        await expect(home.getByTestId("service-card-friendsTab")).toHaveAttribute("href", /\/chat\?tab=friends$/);

        for (const width of [320, 390, 768, 1024, 1440]) {
            await page.setViewportSize({ width, height: 844 });
            const mobile = width < 1024;
            await expect(page.getByTestId("mobile-dock")).toBeVisible({ visible: mobile });
            await expect(page.getByTestId("app-sidebar")).toBeVisible({ visible: !mobile });
            await page.evaluate(() => document.fonts.ready.then(() => undefined));

            // 본문에서 가로 스크롤이 숨겨진 경우도 개별 카드의 위치로 확인한다.
            await expect.poll(() => home.evaluate((root) => {
                const frame = root.getBoundingClientRect();
                return Array.from(root.querySelectorAll("a")).every((link) => {
                    const box = link.getBoundingClientRect();
                    return box.left >= frame.left - 1 && box.right <= frame.right + 1
                        && link.scrollWidth <= link.clientWidth + 1;
                });
            })).toBe(true);
        }

        // 카드 주소와 사이드바 주소는 언어 접두사, 쿼리 문자열까지 일치해야 한다.
        for (const id of ["chat", "friendsTab", "voice", "documentTranslation", "support"]) {
            const target = await home.getByTestId(`service-card-${id}`).getAttribute("href");
            const sidebar = page.getByTestId("app-sidebar").locator(`a[data-service="${id}"]`);
            expect(target).toBeTruthy();
            await expect(sidebar).toHaveAttribute("href", target ?? "");
        }
    });
}
