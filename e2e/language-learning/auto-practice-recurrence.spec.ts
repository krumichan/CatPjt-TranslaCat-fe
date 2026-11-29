import { expect, test } from "../fixtures/mock-test";
import { fulfillApiJson } from "../support/api-mocks";
import { mockLanguageLearningBase } from "../support/language-learning-mocks";
import { responseDto } from "../support/mock-data";

const workspace = "**/api/v1/language-learning/auto-practice";

test("트랜슬라캣 계획에서 주간 요일과 월간 일자·말일을 각각 저장하고 다시 연다", async ({ page }) => {
    // 준비: 운영 설정 대신 하나의 합성 활성 계획으로 수정과 새로고침을 검증한다.
    await mockLanguageLearningBase(page);
    let plan = {
        id: "repeat", revision: 1, name: "복습 계획", studyTime: "18:00", enabled: true,
        originLanguage: "ko", learningLanguage: "ja", areas: { WRITING_TRANSLATION: { standard: 1 } },
    };
    await page.route(workspace, (route) => fulfillApiJson(route, responseDto({
        timezone: "Asia/Tokyo", plans: [plan], limits: { WRITING_TRANSLATION: 5 },
        writingLimit: 8, availableAreas: ["WRITING_TRANSLATION"], jobs: [],
    })));
    await page.route(`${workspace}/plans/repeat`, (route) => {
        const save = route.request().postDataJSON();
        plan = { ...plan, ...save, revision: plan.revision + 1 };
        return fulfillApiJson(route, responseDto(plan));
    });

    // 실행: 매주를 고르기만 해서는 저장할 수 없고, 선택한 요일을 함께 보낸다.
    await page.goto("/ko/language-learning/settings/plans?mode=translacat");
    const list = page.getByTestId("auto-practice-list");
    const editor = page.getByTestId("auto-practice-editor");
    await list.getByRole("button", { name: "편집" }).click();
    await editor.getByRole("button", { name: "매주" }).click();
    await expect(editor.getByRole("button", { name: "저장", exact: true })).toBeDisabled();
    const week = editor.getByRole("group", { name: "실행 요일" });
    await week.getByRole("button", { name: "월", exact: true }).click();
    await week.getByRole("button", { name: "금", exact: true }).click();
    const weekly = page.waitForRequest((request) => request.method() === "PUT" && request.url().endsWith("/plans/repeat"));
    await editor.getByRole("button", { name: "저장", exact: true }).click();
    expect((await weekly).postDataJSON().schedule).toEqual({ repeat: "WEEKLY", weekdays: [1, 5] });
    await expect(list.getByText(/매주 \(월, 금\)/)).toBeVisible();

    // 실행·검증: 월간 지정일과 말일을 저장하고 새로고침 뒤 기존 값을 복구한다.
    await list.getByRole("button", { name: "편집" }).click();
    await editor.getByRole("button", { name: "매월" }).click();
    const month = editor.getByRole("group", { name: "실행 일자" });
    await month.getByRole("button", { name: "15", exact: true }).click();
    await month.getByRole("checkbox", { name: "매월 마지막 날" }).check();
    const monthly = page.waitForRequest((request) => request.method() === "PUT" && request.url().endsWith("/plans/repeat"));
    await editor.getByRole("button", { name: "저장", exact: true }).click();
    expect((await monthly).postDataJSON().schedule).toEqual({ repeat: "MONTHLY", monthDays: [15], includeLastDay: true });
    await page.reload();
    await expect(list.getByText(/매월 \(15일, 월말\)/)).toBeVisible();
    await list.getByRole("button", { name: "편집" }).click();
    await expect(month.getByRole("button", { name: "15", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(month.getByRole("checkbox", { name: "매월 마지막 날" })).toBeChecked();
});
