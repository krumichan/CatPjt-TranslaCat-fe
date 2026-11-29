import { WEB_AI_AREA_GROUPS } from "../../src/features/language-learning/web-ai/webAiSchedule";
import { expect, test } from "../fixtures/mock-test";
import { fulfillApiJson } from "../support/api-mocks";
import { mockLanguageLearningBase } from "../support/language-learning-mocks";
import { responseDto } from "../support/mock-data";

const workspaceRoute = "**/api/v1/language-learning/auto-practice";
const limits = Object.fromEntries(WEB_AI_AREA_GROUPS.flatMap(({ areas }) => areas).map((area) => [area, 5]));

test("자동 플랜은 0시와 유형별 수량을 저장하고 새로고침 뒤 활성 플랜을 표시한다", async ({ page }) => {
    // 준비: 실제 FE와 인증 경계는 실행하고 저장 API만 합성한다.
    await mockLanguageLearningBase(page);
    await page.route("**/api/v1/language-learning/web-ai/plans", (route) =>
        fulfillApiJson(route, responseDto({ plans: [] })),
    );
    const existing = {
        id: "prior", revision: 1, name: "저녁 플랜", studyTime: "18:00", enabled: true, pauseReason: null,
        originLanguage: "ko", learningLanguage: "ja", areas: { WRITING_TRANSLATION: { standard: 1 } },
    };
    let plans: Record<string, unknown>[] = [existing];
    await page.route(workspaceRoute, (route) => fulfillApiJson(route, responseDto({
        timezone: "Asia/Tokyo", plans, limits, writingLimit: 8, availableAreas: ["WRITING_TRANSLATION"], jobs: [],
    })));
    await page.route(`${workspaceRoute}/plans`, (route) => {
        const body = route.request().postDataJSON();
        expect(body).toMatchObject({
            name: "자정 플랜", studyTime: "00:00", enabled: true,
            areas: { WRITING_TRANSLATION: { easy: 2, standard: 0, hard: 0 } },
        });
        const result = { ...body, id: "new", revision: 1, originLanguage: "ko", learningLanguage: "ja" };
        plans = [{ ...existing, enabled: false }, result];
        return fulfillApiJson(route, responseDto(result));
    });

    // 실행: 자동 생성 설정만 저장하며 브라우저에서 모델이나 생성 API를 호출하지 않는다.
    await page.goto("/language-learning/settings");
    await page.locator("#automatic-practice").getByRole("link", { name: "계획 관리" }).click();
    await expect(page).toHaveURL(/\/language-learning\/settings\/plans$/);
    await page.getByRole("button", { name: "새 계획" }).first().click();
    await page.getByTestId("learning-plan-method-picker").getByRole("button", { name: /^TranslaCat/ }).click();
    const editor = page.getByTestId("auto-practice-editor");
    await editor.getByLabel("플랜 이름").fill("자정 플랜");
    await editor.locator('input[type="time"]').fill("00:00");
    await editor.getByRole("checkbox", { name: "번역 작문" }).check();
    await editor.getByRole("spinbutton", { name: "번역 작문 쉬움" }).fill("2");
    await editor.getByRole("spinbutton", { name: "번역 작문 적정" }).fill("0");
    await expect(editor.getByText("전송 프롬프트")).toHaveCount(0);
    await expect(editor.getByText("자유 말하기")).toHaveCount(0);
    await editor.getByLabel("이 플랜 활성화").check();
    await editor.getByRole("button", { name: "저장", exact: true }).click();

    // 검증: 서버가 돌려준 단일 활성 플랜과 예약 시각을 새로고침 뒤에도 읽는다.
    const list = page.getByTestId("auto-practice-list");
    await expect(list.getByText("자정 플랜", { exact: true })).toBeVisible();
    await page.reload();
    await page.getByRole("button", { name: "TranslaCat", exact: true }).click();
    await expect(list.getByText(/00:00.*Asia\/Tokyo/)).toBeVisible();
    await expect(list.getByRole("button", { name: "비활성화 자정 플랜", pressed: true })).toBeVisible();
    await expect(list.getByRole("button", { name: "활성화 저녁 플랜", pressed: false })).toBeVisible();
});

test("모바일에서도 공통 준비 조건을 확인하고 키워드가 없으면 새 계획이 잠긴다", async ({ page }) => {
    // 준비: 기본 언어 설정만 완료하고 유효한 키워드는 비워 둔다.
    await page.setViewportSize({ width: 390, height: 844 });
    await mockLanguageLearningBase(page);
    await page.route("**/api/v1/language-learning/keywords/effective", (route) =>
        fulfillApiJson(route, responseDto({ candidates: [] })),
    );
    await page.route(workspaceRoute, (route) => fulfillApiJson(route, responseDto({
        timezone: "Asia/Tokyo", plans: [], limits, writingLimit: 8, availableAreas: ["WRITING_TRANSLATION"], jobs: [],
    })));

    // 검증: 개인 설정과 직접 진입한 관리 페이지가 같은 준비 상태를 사용한다.
    await page.goto("/language-learning/settings");
    await expect(page.locator("#automatic-practice").getByRole("button", { name: "계획 관리" })).toBeDisabled();
    await page.goto("/language-learning/settings/plans?mode=translacat");
    await expect(page.getByRole("button", { name: "새 계획" })).toBeDisabled();
    await expect(page.getByTestId("web-ai-plan-prerequisites").getByRole("link"))
        .toHaveAttribute("href", /#learning-keywords$/);
});

test("대시보드는 비활성화된 플랜의 이월 문제를 기존 학습 링크로 보여준다", async ({ page }) => {
    // 준비: 수요일 조회 시 화요일에 준비된 Reading 분량이 남아 있다.
    await mockLanguageLearningBase(page);
    const requests: string[] = [];
    await page.route(workspaceRoute, (route) => {
        requests.push(route.request().method());
        return fulfillApiJson(route, responseDto({
            timezone: "Asia/Tokyo", plans: [], limits, writingLimit: 8, availableAreas: ["READING_COMPREHENSION"],
            jobs: [{ id: 12, area: "READING_COMPREHENSION", learningDate: "2026-11-24", resourceId: "125",
                state: "READY", reason: null }],
        }));
    });

    // 실행·검증: 읽기 요청으로 기존 세트 위치가 표시된다.
    await page.goto("/language-learning");
    const card = page.getByTestId("prepared-practice");
    await expect(card.getByText("2026-11-24 · 준비 완료")).toBeVisible();
    await expect(card.getByRole("link", { name: "문제 풀기" }))
        .toHaveAttribute("href", /\/language-learning\/reading\/session\/125$/);
    expect(requests.length).toBeGreaterThan(0);
    expect(requests.every((method) => method === "GET")).toBe(true);
});

test("수동 요청 뒤 같은 회차를 사용하고 자정 전에는 학습 링크를 숨긴다", async ({ page }) => {
    await mockLanguageLearningBase(page);
    const base = {
        timezone: "Asia/Tokyo", limits, writingLimit: 8, availableAreas: ["READING_COMPREHENSION"],
        plans: [{
            id: "active", revision: 1, name: "자정 플랜", studyTime: "00:00", enabled: true,
            originLanguage: "ko", learningLanguage: "ja", areas: { READING_COMPREHENSION: { standard: 1 } },
        }],
    };
    const moved = {
        id: 12, area: "READING_COMPREHENSION", requestedDate: "2026-11-24", learningDate: "2026-11-25",
        availableAt: "2026-11-24T15:00:00Z", resourceId: null, state: "LOCKED", reason: null,
    };
    const manual = { learningDate: "2026-11-24", rolloverAt: "2026-11-24T12:00:00Z" };
    let posts = 0;
    let unlocked = false;
    await page.route(workspaceRoute, (route) => fulfillApiJson(route, responseDto({
        ...base,
        manual: posts ? null : manual,
        jobs: posts ? [unlocked ? { ...moved, state: "READY", resourceId: "-25" } : moved] : [],
    })));
    await page.route(`${workspaceRoute}/manual`, (route) => {
        expect(route.request().method()).toBe("POST");
        posts++;
        return fulfillApiJson(route, responseDto({ ...base, jobs: [moved], manual: null }));
    });

    // 準備ボタンから一度だけ予約し、翌日公開の案内に切り替える。
    await page.goto("/language-learning");
    const card = page.getByTestId("prepared-practice");
    await expect(card.getByText(/21:00까지 준비되지 않으면/)).toBeVisible();
    await card.getByRole("button", { name: "오늘 문제 만들기" }).click();
    await expect(card.getByText(/00:00부터 풀 수 있어요/)).toBeVisible();
    await expect(card.getByRole("link", { name: "문제 풀기" })).toHaveCount(0);
    await expect(card.getByRole("button", { name: "오늘 문제 만들기" })).toHaveCount(0);

    // 翌日の公開状態を読み直すだけで、同じセットを再生成せず開ける。
    unlocked = true;
    await page.reload();
    await expect(card.getByRole("link", { name: "문제 풀기" }))
        .toHaveAttribute("href", /\/language-learning\/reading\/session\/-25$/);
    expect(posts).toBe(1);
});
