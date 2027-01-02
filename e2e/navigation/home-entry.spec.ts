import { expect, installMockAuthCookie, test } from "../fixtures/mock-test";
import { fulfillJson, mockCommonPageDependencies, mockIdleWebSocket } from "../support/api-mocks";
import { responseDto } from "../support/mock-data";
import { TEST_USERS } from "../support/test-users";

for (const [locale, photo, boards] of [
    ["ko", "사진 번역", "게시판"],
    ["ja", "写真翻訳", "掲示板"],
    ["learning", "写真翻訳", "掲示板"],
    ["en", "Photo", "Boards"],
] as const) {
    test(`${locale} 사이드바와 홈의 사진 번역·게시판 이름과 경로가 일치한다`, async ({ page }) => {
        // 준비. 사이드바와 바로가기 카드를 함께 표시한다.
        await mockCommonPageDependencies(page);
        await mockIdleWebSocket(page);
        await page.setViewportSize({ width: 1440, height: 960 });

        // 실행
        await page.goto(`/${locale}`);
        const sidebar = page.getByTestId("app-sidebar");

        // 검증. 화면에 보이는 이름과 보조 기기가 읽는 이름을 모두 확인한다.
        for (const [key, label] of [["cameraTranslation", photo], ["boards", boards]] as const) {
            const menu = sidebar.locator(`a[data-service="${key}"]`);
            const card = page.getByTestId(`service-card-${key}`);
            await expect(menu).toHaveText(label);
            await expect(menu).toHaveAccessibleName(label);
            // 설명 문구와 제목을 구분하고 두 요소가 실제로 보이는지 확인한다.
            await expect(card.locator("strong")).toHaveText(label);
            await expect(card.locator("strong")).toBeVisible();
            await expect(card.locator("small")).toHaveText(/\S/);
            await expect(card.locator("small")).toBeVisible();
            await expect(card).toHaveAccessibleName(label);
            await expect(card).toHaveAttribute("href", /.+/);
            expect(await menu.getAttribute("href")).toBe(await card.getAttribute("href"));
        }
    });
}

test("남은 듣기 문제로 돌아가고 다른 계정의 바로가기 설정은 숨긴다", async ({ context, page }) => {
    // 준비. 세션 생성 없이 이미 등록된 듣기 항목만 조회한다.
    await mockCommonPageDependencies(page, TEST_USERS.A);
    await mockIdleWebSocket(page);
    await page.route("**/listening/sessions/active", (route) => fulfillJson(route, responseDto({
        active: true,
        session: {
            sessionId: 12, targetItemCount: 5, completedItemCount: 2,
            status: "IN_PROGRESS", resumableUntil: new Date(Date.now() + 60000).toISOString(),
        },
    })));

    // 실행. 첫 계정의 표시 방식을 변경한 뒤 같은 브라우저에서 계정을 바꾼다.
    await page.goto("/ko");
    const resume = page.getByTestId("home-continue");
    await expect(resume).toHaveAttribute("href", /listening\/session\/12$/);
    await expect(resume).toContainText("3문제 남음");
    await page.screenshot({ path: test.info().outputPath("home-resume.png"), animations: "disabled" });
    await page.goto("/ko/settings/general");
    await page.getByTestId("home-mode-translate").click();
    await expect(page.getByTestId("home-mode-translate")).toHaveAttribute("aria-pressed", "true");
    await installMockAuthCookie(context, "USER", { user: TEST_USERS.B });
    await mockCommonPageDependencies(page, TEST_USERS.B);

    // 검증. 이전 사용자의 번역 우선 설정과 관리자 전용 항목은 표시하지 않는다.
    await page.goto("/ko");
    await expect(resume).toHaveAttribute("href", /listening\/session\/12$/);
    await expect(page.getByTestId("service-card-novel")).toHaveCount(0);
});

for (const [locale, width] of [["ko", 320], ["ja", 390], ["en", 768], ["learning", 1280]] as const) {
    test(`${locale} 홈과 번역 화면의 주요 동작이 ${width}px 안에 있다`, async ({ page }) => {
        // 준비. 안내 화면을 열 때 실제 업로드나 번역 작업을 만들지 않는다.
        await mockCommonPageDependencies(page);
        await mockIdleWebSocket(page);
        await page.setViewportSize({ width, height: 880 });
        const posted: string[] = [];
        page.on("request", (request) => {
            if (request.method() === "POST" && request.url().includes("/api/v1/")) {
                posted.push(new URL(request.url()).pathname);
            }
        });

        // 실행. 제품 링크가 활성화된 메뉴만 순회한다.
        await page.goto(`/${locale}`);
        await expect(page.getByTestId("service-card-voice")).toBeVisible();
        const entries = ["cameraTranslation", "voice", "documentTranslation", "imageTranslation"];
        const routes = await Promise.all(entries.map((id) =>
            page.getByTestId(`service-card-${id}`).evaluateAll((nodes) =>
                nodes.map((node) => (node as HTMLAnchorElement).href)),
        ));
        expect(routes.flat().length).toBeGreaterThanOrEqual(3);
        for (const url of routes.flat()) {
            await page.goto(url);
            const title = page.getByRole("heading", { level: 1 }).first();
            await expect(title).toBeVisible();
            await page.evaluate(() => document.fonts.ready.then(() => undefined));
            const outside = await page.locator("main button:visible, main h1:visible").evaluateAll((nodes) =>
                nodes.filter((node) => {
                    // 닫힌 메뉴는 화면 밖으로 이동하고 inert로 키보드와 포인터 접근도 차단한다.
                    if (node.closest("[inert]")) return false;
                    const bounds = node.getBoundingClientRect();
                    return bounds.left < -1 || bounds.right > innerWidth + 1;
                }).map((node) => [node.tagName, node.getAttribute("aria-label"), node.textContent?.slice(0, 50)]),
            );

            // 검증. 스크롤 컨테이너가 가로 넘침을 가린 경우도 구분한다.
            expect(outside, url).toEqual([]);
            const name = new URL(url).pathname.split("/").pop();
            await page.screenshot({ path: test.info().outputPath(`home-${locale}-${name}.png`), animations: "disabled" });
        }
        expect(posted).toEqual([]);
    });
}
