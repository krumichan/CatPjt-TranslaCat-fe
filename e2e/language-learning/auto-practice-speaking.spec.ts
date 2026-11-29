import { expect, test } from "../fixtures/mock-test";
import { fulfillApiJson } from "../support/api-mocks";
import { mockLanguageLearningBase, mockLanguageLearningSpeaking } from "../support/language-learning-mocks";
import { createReadAloudDetail } from "../support/language-learning-read-aloud-mocks";
import { responseDto } from "../support/mock-data";

const workspace = "**/api/v1/language-learning/auto-practice";
const limits = { SPEAKING_GUIDED: 4, SPEAKING_READ_ALOUD: 4 };
const base = {
    timezone: "Asia/Tokyo", plans: [], limits, writingLimit: 8, speakingLimit: 2,
    availableAreas: ["SPEAKING_GUIDED", "SPEAKING_READ_ALOUD"],
};

test("트랜슬라캣 말하기 계획은 사전 준비 가능한 두 유형과 합산 상한을 적용한다", async ({ page }) => {
    await mockLanguageLearningBase(page);
    await page.route(workspace, (route) => fulfillApiJson(route, responseDto({ ...base, jobs: [] })));

    await page.goto("/ko/language-learning/settings/plans?mode=translacat");
    await page.getByRole("button", { name: "새 계획" }).first().click();
    await page.getByTestId("learning-plan-method-picker").getByRole("button", { name: /^TranslaCat/ }).click();
    const editor = page.getByTestId("auto-practice-editor");
    await editor.getByLabel("플랜 이름").fill("말하기 계획");
    await editor.getByRole("checkbox", { name: "듣고 따라 말하기" }).check();
    await editor.getByRole("checkbox", { name: "가이드 말하기" }).check();
    await expect(editor.getByRole("checkbox", { name: "자유 말하기" })).toHaveCount(0);
    const save = editor.getByRole("button", { name: "저장", exact: true });
    await expect(save).toBeEnabled();
    await editor.getByRole("spinbutton", { name: "가이드 말하기 적정" }).fill("2");
    await expect(save).toBeDisabled();
});

test("공개된 따라 말하기를 열면 새 생성 없이 준비된 원문과 음성을 사용하는 화면으로 이동한다", async ({ page }) => {
    await mockLanguageLearningBase(page);
    await mockLanguageLearningSpeaking(page);
    const detail = createReadAloudDetail(0);
    detail.session.maxTurns = 3;
    let starts = 0;
    let creates = 0;
    const job = { id: 12, learningDate: "2026-11-24", reason: null };
    await page.route(workspace, (route) => fulfillApiJson(route, responseDto({ ...base, jobs: [
        { ...job, area: "SPEAKING_READ_ALOUD", state: "READY", resourceId: "-12" },
        { ...job, id: 13, area: "SPEAKING_GUIDED", state: "LOCKED", resourceId: null },
    ] })));
    await page.route(`${workspace}/jobs/12/start`, (route) => {
        expect(route.request().method()).toBe("POST");
        starts++;
        return fulfillApiJson(route, responseDto({ sessionId: 301 }));
    });
    await page.route("**/api/v1/language-learning/speaking/sessions", (route) => {
        if (route.request().method() === "POST") creates++;
        return route.fallback();
    });
    await page.route("**/api/v1/language-learning/speaking/sessions/301", (route) => fulfillApiJson(route, responseDto(detail)));

    await page.goto("/ko/language-learning");
    const card = page.getByTestId("prepared-practice");
    const open = card.getByRole("button", { name: "문제 풀기" });
    await expect(open).toHaveCount(1);
    await open.click();
    await expect(page).toHaveURL(/\/speaking\/301$/);
    await expect(page.getByTestId("read-aloud-problem-panel")).toContainText("오늘의 문제 1/1");
    const prompt = page.getByTestId("speaking-practice-prompt");
    await expect(prompt).toContainText("明日は友達と映画を見に行きます。");
    await expect(prompt.getByRole("button", { name: "느리게 재생", exact: true })).toBeEnabled();
    expect(starts).toBe(1);
    expect(creates).toBe(0);
});
