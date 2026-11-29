import { expect, test } from "../fixtures/mock-test";
import { fulfillApiJson } from "../support/api-mocks";
import { LANGUAGE_LEARNING_LEVEL_STATUS, mockLanguageLearningBase } from "../support/language-learning-mocks";
import { responseDto } from "../support/mock-data";

const workspaceRoute = "**/api/v1/language-learning/auto-practice";
const workspace = { timezone: "Asia/Tokyo", jobs: [], limits: {}, availableAreas: [], writingLimit: 8 };
const plan = { originLanguage: "ko", revision: 1, pauseReason: null, areas: {} };

for (const viewport of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
    test(`마이 페이지 ${viewport.width}px에서 학습 상태와 카드 배치, 통합 계획 진입을 검증한다`, async ({ page }, testInfo) => {
        // 준비: 다른 학습 언어와 비활성 계획은 상단 상태에서 제외되어야 한다.
        await mockLanguageLearningBase(page);
        await page.setViewportSize(viewport);
        await page.route(workspaceRoute, (route) => {
            expect(route.request().method()).toBe("GET");
            return fulfillApiJson(route, responseDto({
                ...workspace,
                plans: [
                    { ...plan, id: "other-language", name: "영어 계획", enabled: true, learningLanguage: "en", studyTime: "22:00" },
                    { ...plan, id: "inactive", name: "지난 계획", enabled: false, learningLanguage: "ja", studyTime: "13:00" },
                    { ...plan, id: "active", name: "저녁 계획", enabled: true, learningLanguage: "ja", studyTime: "18:00" },
                ],
            }));
        });
        await page.route("**/api/v1/language-learning/web-ai/plans", (route) => {
            expect(route.request().method()).toBe("GET");
            return fulfillApiJson(route, responseDto({ plans: [] }));
        });

        // 실행·검증: 메뉴에 표시되는 이름과 상단 상태, 카드의 실제 화면 좌표를 확인한다.
        await page.goto("/ko/language-learning/history");
        await page.getByTestId("language-learning-tab-settings").click();
        await expect(page.getByRole("heading", { name: "마이 페이지", exact: true })).toBeVisible();
        await expect(page.getByTestId("language-learning-tab-settings")).toHaveAccessibleName("마이 페이지");
        const status = page.getByTestId("learning-my-page-status");
        await expect(status.locator("dd")).toHaveText(["일본어", "중상급", "18:00 Asia/Tokyo"]);
        const grid = page.getByTestId("learning-my-page-actions");
        await expect(grid.getByRole("heading")).toHaveText([
            "기본 설정", "학습 키워드", "학습 수준 다시 측정하기", "학습 계획 세우기",
        ]);
        const rows = await grid.locator(":scope > section").evaluateAll((cards) =>
            cards.map((card) => ({ x: card.getBoundingClientRect().x, y: card.getBoundingClientRect().y })),
        );
        if (viewport.width > 1000) {
            expect(rows[1].x).toBeGreaterThan(rows[0].x);
            expect(rows[1].y).toBe(rows[0].y);
            expect(rows[2].x).toBe(rows[0].x);
            expect(rows[2].y).toBeGreaterThan(rows[0].y);
            expect(rows[3]).toEqual({ x: rows[1].x, y: rows[2].y });
        } else {
            expect(new Set(rows.map(({ x }) => x)).size).toBe(1);
            expect(rows[1].y).toBeGreaterThan(rows[0].y);
            expect(rows[2].y).toBeGreaterThan(rows[1].y);
            expect(rows[3].y).toBeGreaterThan(rows[2].y);
        }
        const overflows = await page.locator("main.overflow-y-auto").evaluate(
            (element) => element.scrollWidth > element.clientWidth,
        );
        expect(overflows).toBe(false);
        await page.screenshot({ path: testInfo.outputPath(`my-page-${viewport.width}.png`) });
        await expect(grid.getByRole("link", { name: "레벨 재확인" })).toHaveAttribute("href", /\/language-learning\/level-test$/);

        // 실행·검증: 어느 화면 크기에서도 두 방식이 포함된 한 계획 화면에 진입한다.
        await grid.getByRole("link", { name: "계획 관리" }).click();
        await expect(page).toHaveURL(/\/language-learning\/settings\/plans$/);
        const methods = page.getByRole("group", { name: "학습 계획 방식" });
        await expect(methods.getByRole("button", { name: "웹 AI", pressed: true })).toBeVisible();
        await methods.getByRole("button", { name: "TranslaCat" }).click();
        await expect(page.getByTestId("auto-practice-plans")).toBeVisible();
        await page.getByRole("link", { name: "마이 페이지로", exact: true }).click();
        await expect(page.getByRole("heading", { name: "마이 페이지", exact: true })).toBeVisible();
    });
}

test("마이 페이지에서 기본 설정·학습 키워드를 열고 직접 링크와 돌아가기를 사용한다", async ({ page }) => {
    // 준비: 첫 측정 전에도 네 카드와 서브 화면을 제공한다.
    await mockLanguageLearningBase(page);
    await page.route(workspaceRoute, (route) => fulfillApiJson(route, responseDto({ ...workspace, plans: [] })));
    await page.route("**/api/v1/language-learning/level-test/status", (route) => fulfillApiJson(route, responseDto({
        ...LANGUAGE_LEARNING_LEVEL_STATUS, initialLevelTestCompleted: false, proficiencyBand: null,
    })));
    await page.goto("/ko/language-learning/settings");
    const status = page.getByTestId("learning-my-page-status");
    await expect(status).toContainText("아직 측정하지 않았어요");
    await expect(status).toContainText("활성 TranslaCat 계획 없음");
    await expect(page.getByRole("link", { name: "레벨 테스트로 이동" })).toBeVisible();

    // 실행·검증: 두 상세는 각각 한 개씩 열리고 새로고침과 브라우저 이력으로 복원된다.
    const basics = page.locator("#learning-settings");
    const keywords = page.locator("#learning-keywords");
    await expect(basics).toBeHidden();
    await expect(keywords).toBeHidden();
    await page.getByRole("link", { name: "기본 설정 열기" }).click();
    await expect(basics).toBeFocused();
    await expect(keywords).toBeHidden();
    await page.getByRole("link", { name: "학습 키워드 열기" }).click();
    await expect(keywords).toBeFocused();
    await expect(basics).toBeHidden();
    await page.goBack();
    await expect(basics).toBeFocused();
    await page.reload();
    await expect(basics).toBeVisible();
    await expect(keywords).toBeHidden();
});
