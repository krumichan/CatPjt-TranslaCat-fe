import type { Locator, Page } from "@playwright/test";

import { expect, test } from "../fixtures/mock-test";
import { mockLanguageLearningLevelTest } from "../support/language-learning-level-test-mocks";
import { mockLanguageLearningBase } from "../support/language-learning-mocks";

/** 学習ページの見出し・タブ・本文カードの左右端を比較する。 */
// 学習画面の見出し・タブ・カードの左右端がそろうか、描画済みの矩形を比較する。
async function expectLearningWidth(page: Page, card: Locator) {
    const hero = page.getByTestId("language-learning-hero");
    const tabs = page.getByTestId("language-learning-tabs");
    await expect(card).toBeVisible();


    // カードの表示を待った後で、同じビューポートの位置をまとめて測る。
    const [heroBounds, tabBounds, cardBounds] = await Promise.all([
        hero.boundingBox(), tabs.boundingBox(), card.boundingBox(),
    ]);
    expect(heroBounds).not.toBeNull();
    expect(tabBounds).not.toBeNull();
    expect(cardBounds).not.toBeNull();
    for (const bounds of [tabBounds!, cardBounds!]) {
        expect(bounds.x).toBeCloseTo(heroBounds!.x);
        expect(bounds.x + bounds.width).toBeCloseTo(heroBounds!.x + heroBounds!.width);
    }
}

for (const width of [1600, 390]) {
    test(`레벨 테스트 다섯 화면의 본문을 제목과 메뉴 너비에 맞춘다 (${width}px)`, async ({ page }) => {
        // 준비: 재측정 안내와 진행 중 화면, 저장된 종합 결과와 이력을 같은 데이터로 표시한다.
        await page.setViewportSize({ width, height: 900 });
        await mockLanguageLearningBase(page);
        await mockLanguageLearningLevelTest(page);

        // 실행·검증: 정상 데이터가 로드된 후 각 화면의 카드 바깥 경계를 비교한다.
        await page.goto("/ko/language-learning/level-test");
        await expectLearningWidth(page, page.getByRole("button", { name: "테스트 시작" }).locator("xpath=ancestor::section[1]"));

        await page.goto("/ko/language-learning/level-test/session/3101");
        await expectLearningWidth(page, page.getByRole("progressbar").locator("xpath=ancestor::section[1]"));
        await expectLearningWidth(page, page.getByRole("heading", { name: "어휘", exact: true }).locator("xpath=ancestor::section[1]"));

        await page.goto("/ko/language-learning/level-test/result/3101");
        await expectLearningWidth(page, page.getByText("81", { exact: true }).locator("xpath=ancestor::section[1]"));

        await page.goto("/ko/language-learning/level-test/history");
        await expectLearningWidth(page, page.getByRole("link", { name: /Multi-skill Level Test/ }));

        await page.goto("/ko/language-learning/level-test/history/3101");
        await expectLearningWidth(page, page.getByRole("heading", { name: "종합 81" }).locator("xpath=ancestor::section[1]"));
        await expectLearningWidth(page, page.getByTestId("level-test-history-item-1"));
    });
}

test("대시보드와 마이 페이지도 공통 너비를 사용한다", async ({ page }) => {
    // 준비: 레벨 테스트와 동일한 데스크톱 너비에서 일반 학습 화면을 연다.
    await page.setViewportSize({ width: 1600, height: 900 });
    await mockLanguageLearningBase(page);

    // 검증: 대시보드 본문과 마이 페이지의 학습 상태 카드가 공통 메뉴에 정렬된다.
    await page.goto("/ko/language-learning");
    await expectLearningWidth(page, page.getByTestId("language-learning-dashboard"));
    await page.goto("/ko/language-learning/settings");
    await expectLearningWidth(page, page.getByTestId("learning-my-page-status"));
});
