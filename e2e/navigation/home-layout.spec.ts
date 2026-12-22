import { expect, installMockAuthCookie, test } from "../fixtures/mock-test";
import { mockCommonPageDependencies, mockIdleWebSocket } from "../support/api-mocks";
import { TEST_USERS } from "../support/test-users";

// 한국어 문구를 검증하므로 실행기 기본 언어와 분리한다.
test.use({ locale: "ko-KR" });

test("모바일에서 선택한 홈은 같은 브라우저의 PC 폭에서도 유지한다", async ({ page, context }) => {
    // 준비
    await installMockAuthCookie(context, "USER");
    await mockCommonPageDependencies(page, TEST_USERS.A, "USER");
    await mockIdleWebSocket(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");

    // 첫 화면을 확인한 뒤 번역 홈으로 변경한다.
    await expect(page.getByTestId("home-continue")).toBeVisible();
    const dock = page.getByTestId("mobile-dock");
    await expect(dock).toBeVisible();
    // 고정 배경이 하단 메뉴 글자를 가린 경우, 아이콘만 보여도 실패해야 한다.
    const covered = await dock.getByRole("link").evaluateAll((links) =>
        links.some((link) => {
            const rect = link.getBoundingClientRect();
            const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.bottom - 10);
            return !link.contains(hit);
        }),
    );
    expect(covered).toBe(false);
    await expect(page.getByTestId("service-card-documentTranslation")).toHaveAttribute("href", /document-translation$/);
    await page.screenshot({ path: test.info().outputPath("home-mobile.png"), animations: "disabled" });
    await page.getByRole("link", { name: "순서 편집" }).click();
    await page.getByTestId("home-mode-translate").click();
    await page.getByRole("button", { name: "문서 번역 뒤로" }).click();
    await page.goto("/");
    await expect(page.getByTestId("home-continue")).toHaveCount(0);
    await expect(page.getByTestId("service-card-voice")).toBeVisible();
    await page.screenshot({ path: test.info().outputPath("home-focus.png"), animations: "disabled" });

    // PC에서도 같은 설정을 사용하고 권한 없는 항목은 노출하지 않는다.
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.reload();
    await expect(page.getByTestId("home-continue")).toHaveCount(0);
    await expect(page.getByTestId("mobile-dock")).toBeHidden();
    await expect(page.getByTestId("service-card-novel")).toHaveCount(0);
    await expect(page.getByTestId("app-sidebar").getByRole("link", { name: "문서 번역" })).toBeVisible();
    expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBeTruthy();
});
