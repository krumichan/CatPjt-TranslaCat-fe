import { WEB_AI_AREA_GROUPS } from "../../src/features/language-learning/web-ai/webAiSchedule";
import { expect, test } from "../fixtures/mock-test";
import { fulfillApiJson } from "../support/api-mocks";
import {
    LANGUAGE_LEARNING_LISTENING_DAILY_SET,
    LANGUAGE_LEARNING_LISTENING_SESSION,
    mockLanguageLearningBase,
    mockLanguageLearningListening,
} from "../support/language-learning-mocks";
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
    const previous = card.getByRole("region", { name: "이전 미완료 문제" });
    await expect(card.getByRole("region", { name: "오늘 문제" }))
        .toContainText("아직 준비된 문제가 없습니다.");
    await expect(previous.getByText("1건", { exact: true }).first()).toBeVisible();
    await expect(previous.getByText("독해 문제")).toBeHidden();
    await previous.getByRole("button", { name: "이전 미완료 문제" }).click();
    await previous.getByText("2026-11-24", { exact: true }).click();
    await expect(previous.getByText("준비 완료")).toBeVisible();
    await expect(card.getByRole("link", { name: "문제 풀기" }))
        .toHaveAttribute("href", /\/language-learning\/reading\/session\/125$/);
    expect(requests.length).toBeGreaterThan(0);
    expect(requests.every((method) => method === "GET")).toBe(true);
});

test("수동 요청 뒤 같은 회차를 사용하고 자정 전에는 학습 링크를 숨긴다", async ({ page }) => {
    await mockLanguageLearningBase(page);
    await page.clock.setFixedTime(new Date("2026-11-24T11:20:00Z"));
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
    await page.clock.setFixedTime(new Date("2026-11-24T15:01:00Z"));
    await page.reload();
    await expect(card.getByRole("link", { name: "문제 풀기" }))
        .toHaveAttribute("href", /\/language-learning\/reading\/session\/-25$/);
    expect(posts).toBe(1);
});

test("대시보드는 독해·작문 세트만 재시도하고 평가 중에는 시작 링크를 가린다", async ({ page }) => {
    // 준비: 오늘 회차의 평가와 재시도 상태는 바로 보인다.
    await page.clock.setFixedTime(new Date("2026-12-02T03:00:00Z"));
    await mockLanguageLearningBase(page);
    const reading = { id: 21, area: "READING_CONTEXT_INFERENCE", resourceId: "-21", state: "FAILED" };
    const writing = { id: 22, area: "WRITING_TRANSLATION", resourceId: "-22", state: "PARTIAL" };
    const guided = { id: 23, area: "WRITING_GUIDED", resourceId: "-23", state: "EVALUATING" };
    const blocked = {
        id: 24, area: "READING_STRUCTURE", resourceId: null, state: "BLOCKED", reason: "READING_B5_STRUCTURE_DEFERRED",
    };
    const posts: string[] = [];
    await page.route(workspaceRoute, (route) => fulfillApiJson(route, responseDto({
        timezone: "Asia/Tokyo", plans: [], limits, writingLimit: 8,
        jobs: [reading, writing, guided, blocked].map((job) => ({ reason: null, ...job, learningDate: "2026-12-02" })),
    })));
    await page.route("**/api/v1/language-learning/practice/sets/-21/retry-generation", (route) => {
        expect(route.request().method()).toBe("POST");
        posts.push("reading");
        reading.state = "PENDING";
        return fulfillApiJson(route, responseDto({}));
    });
    await page.route("**/api/v1/language-learning/writing/daily/-22/retry-generation", (route) => {
        expect(route.request().method()).toBe("POST");
        posts.push("writing");
        writing.state = "GENERATING";
        return fulfillApiJson(route, responseDto({}));
    });

    // 실행·검증: 부분 준비 분량은 열 수 있고 평가 중인 분량에는 시작 링크가 없다.
    await page.goto("/language-learning");
    const card = page.getByTestId("prepared-practice");
    const readingRow = card.getByRole("listitem").filter({ hasText: "문맥 추론" });
    const writingRow = card.getByRole("listitem").filter({ hasText: "번역 작문" });
    const evaluatingRow = card.getByRole("listitem").filter({ hasText: "가이드 작문" });
    await expect(evaluatingRow.getByText("AI 평가 진행 중")).toBeVisible();
    await expect(evaluatingRow.getByRole("link", { name: "문제 풀기" })).toHaveCount(0);
    await expect(writingRow.getByRole("link", { name: "문제 풀기" })).toBeVisible();
    await expect(card.getByRole("button", { name: "다시 만들기" })).toHaveCount(2);
    const blockedRow = card.getByRole("listitem").filter({ hasText: "요점·구조 파악" });
    await expect(blockedRow.getByText("B5 요점·구조 문제는 아직 지원하지 않아요.", { exact: false })).toBeVisible();
    await expect(blockedRow.getByRole("button")).toHaveCount(0);

    // 각 실패 세트의 기존 재시도 API를 한 번씩 호출하고 서버 상태를 다시 읽는다.
    const [readingRetry] = await Promise.all([
        page.waitForResponse("**/api/v1/language-learning/practice/sets/-21/retry-generation"),
        readingRow.getByRole("button", { name: "다시 만들기" }).click(),
    ]);
    expect(readingRetry.ok()).toBe(true);
    await expect(readingRow).toContainText("준비 중");
    await expect(readingRow.getByRole("button")).toHaveCount(0);

    const [writingRetry] = await Promise.all([
        page.waitForResponse("**/api/v1/language-learning/writing/daily/-22/retry-generation"),
        writingRow.getByRole("button", { name: "다시 만들기" }).click(),
    ]);
    expect(writingRetry.ok()).toBe(true);
    await expect(writingRow).toContainText("준비 중");
    await expect(writingRow.getByRole("button")).toHaveCount(0);
    expect(posts).toEqual(["reading", "writing"]);

    // 평가가 끝나면 대시보드를 새로고침하지 않아도 학습 링크가 돌아온다.
    guided.state = "READY";
    await expect(evaluatingRow.getByRole("link", { name: "문제 풀기" })).toBeVisible({ timeout: 20_000 });
    await expect(evaluatingRow.getByText("AI 평가 진행 중")).toHaveCount(0);
    expect(posts).toEqual(["reading", "writing"]);
});

test("대시보드에서 세트가 없는 실패 예약도 기존 회차에 한 번만 다시 요청한다", async ({ page }) => {
    await page.clock.setFixedTime(new Date("2026-12-05T03:00:00Z"));
    await mockLanguageLearningBase(page);
    const failed = { id: 41, area: "READING_CONTEXT_INFERENCE", resourceId: null, state: "FAILED", canRetryReservation: true };
    const exhausted = { id: 42, area: "READING_STRUCTURE", resourceId: null, state: "FAILED", canRetryReservation: false };
    let retries = 0;
    await page.route(workspaceRoute, (route) => fulfillApiJson(route, responseDto({
        timezone: "Asia/Tokyo", plans: [], limits, writingLimit: 8,
        jobs: [failed, exhausted].map((job) => ({ ...job, reason: null, learningDate: "2026-12-04" })),
    })));
    const retryRoute = workspaceRoute + "/jobs/41/retry";
    await page.route(retryRoute, (route) => {
        expect(route.request().method()).toBe("POST");
        retries++;
        failed.state = "PENDING";
        failed.canRetryReservation = false;
        return route.fulfill({ status: 204 });
    });

    // 이전 날짜를 펼친 다음, 세트가 없는 실패 회차의 재시도를 확인한다.
    await page.goto("/language-learning");
    const card = page.getByTestId("prepared-practice");
    const previous = card.getByRole("region", { name: "이전 미완료 문제" });
    await previous.getByRole("button", { name: "이전 미완료 문제" }).click();
    await previous.getByText("2026-12-04", { exact: true }).click();
    const row = card.getByRole("listitem").filter({ hasText: "문맥 추론" });
    const expiredRow = card.getByRole("listitem").filter({ hasText: "요점·구조 파악" });
    const retry = row.getByRole("button", { name: "다시 만들기" });
    await expect(row.getByRole("link")).toHaveCount(0);
    await expect(expiredRow.getByRole("button")).toHaveCount(0);
    const [response] = await Promise.all([page.waitForResponse(retryRoute), retry.click()]);
    expect(response.status()).toBe(204);
    await expect(row).toContainText("준비 중");
    await expect(retry).toHaveCount(0);

    // 새로고침은 이전 목록을 접고, 다시 열면 저장된 상태를 읽는다.
    await page.reload();
    await expect(row).toBeHidden();
    await previous.getByRole("button", { name: "이전 미완료 문제" }).click();
    await previous.getByText("2026-12-04", { exact: true }).click();
    await expect(row).toContainText("준비 중");
    await expect(retry).toHaveCount(0);
    expect(retries).toBe(1);
});

test("대시보드가 학습 시간대 기준으로 오늘·이전·예정 문제를 나누고 자정에 갱신한다", async ({ page }) => {
    // 준비: UTC로는 3일이고 학습자 시간대로는 4일인 시점에 모바일 화면을 연다.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.clock.install({ time: new Date("2026-12-03T15:05:00Z") });
    await mockLanguageLearningBase(page);
    const requests: string[] = [];
    const jobs = [
        { id: 90, area: "READING_CONTEXT_INFERENCE", learningDate: "2026-12-03",
            resourceId: "-90", state: "PARTIAL", reason: null },
        { id: 91, area: "WRITING_TRANSLATION", learningDate: "2026-12-04",
            resourceId: "-91", state: "READY", reason: null },
        { id: 92, area: "READING_COMPREHENSION", learningDate: "2026-12-05",
            resourceId: null, state: "LOCKED", reason: null, availableAt: "2026-12-04T15:00:00Z" },
        { id: 93, area: "WRITING_GUIDED", learningDate: "2026-12-03",
            resourceId: "-93", state: "COMPLETED", reason: null },
    ];
    await page.route(workspaceRoute, (route) => {
        requests.push(route.request().method());
        return fulfillApiJson(route, responseDto({
            timezone: "Asia/Tokyo", plans: [], limits, writingLimit: 8, jobs,
        }));
    });

    // 검증: 현재·이전·공개 전 회차의 구분과 기존 학습 링크를 확인한다.
    await page.goto("/language-learning");
    const card = page.getByTestId("prepared-practice");
    const today = card.getByRole("region", { name: "오늘 문제" });
    const previous = card.getByRole("region", { name: "이전 미완료 문제" });
    const upcoming = card.getByRole("region", { name: "예정된 문제" });
    await expect(card.getByRole("heading", { level: 3 })).toHaveText([
        "오늘 문제", "이전 미완료 문제", "예정된 문제",
    ]);
    await expect(today.getByText("번역 작문")).toBeVisible();
    await expect(previous.getByText("문맥 추론")).toBeHidden();
    await previous.getByRole("button", { name: "이전 미완료 문제" }).click();
    await previous.getByText("2026-12-03", { exact: true }).click();
    await expect(previous.getByRole("link", { name: "문제 풀기" }))
        .toHaveAttribute("href", /\/language-learning\/reading\/session\/-90$/);
    await expect(card.getByText("가이드 작문")).toHaveCount(0);
    await expect(upcoming.getByText("독해 문제")).toBeVisible();
    await expect(upcoming.getByRole("link", { name: "문제 풀기" })).toHaveCount(0);

    // 자정을 지나면 새로고침 없이 날짜별 위치만 바뀌고 새 준비 요청은 보내지 않는다.
    await page.clock.setSystemTime(new Date("2026-12-04T15:00:00Z"));
    await page.clock.fastForward(30_000);
    await expect(today.getByText("독해 문제")).toBeVisible();
    await expect(previous.getByText("번역 작문")).toBeHidden();
    await previous.getByText("2026-12-04", { exact: true }).click();
    await expect(previous.getByText("번역 작문")).toBeVisible();
    await expect(previous.getByText("문맥 추론")).toBeHidden();
    await expect(upcoming).toHaveCount(0);
    expect(requests.length).toBeGreaterThan(0);
    expect(requests.every((method) => method === "GET")).toBe(true);
});

for (const sameSet of [true, false]) {
    test(sameSet ? "받아쓰기 열기 충돌 뒤 같은 회차를 이어서 연다" : "이전 받아쓰기 세션을 오늘 회차로 열지 않는다", async ({ page }) => {
        // 준비: 오늘 세트는 준비되었고 기존 세션 때문에 새 시작 요청이 충돌한다.
        await page.clock.setFixedTime(new Date("2026-12-07T12:00:00Z"));
        await mockLanguageLearningBase(page);
        await mockLanguageLearningListening(page);
        const set = { ...LANGUAGE_LEARNING_LISTENING_DAILY_SET, dailySetId: 701, learningDate: "2026-12-07" };
        const active = { ...LANGUAGE_LEARNING_LISTENING_SESSION, dailySetId: sameSet ? 701 : 699, sessionId: 702 };
        await page.route(workspaceRoute, (route) => fulfillApiJson(route, responseDto({
            timezone: "Asia/Tokyo", plans: [], limits, jobs: [
                { id: 18, area: "LISTENING_DICTATION", learningDate: "2026-12-07", resourceId: "701", state: "READY" },
            ],
        })));
        await page.route("**/api/v1/language-learning/listening/daily-sets/701", (route) => fulfillApiJson(route, responseDto(set)));
        await page.route("**/api/v1/language-learning/listening/daily-sets/699", (route) =>
            fulfillApiJson(route, responseDto({ ...set, dailySetId: 699, learningDate: "2026-12-06" })));
        await page.route("**/api/v1/language-learning/listening/today/status", (route) =>
            fulfillApiJson(route, responseDto([])));
        await page.route("**/api/v1/language-learning/listening/sessions/active", (route) =>
            fulfillApiJson(route, responseDto({ active: true, session: active })));
        let opens = 0;
        await page.route("**/api/v1/language-learning/listening/sessions", (route) => {
            opens += 1;
            return fulfillApiJson(route, { body: { errorCode: "LISTENING_ACTIVE_SESSION_EXISTS" } }, 400);
        });

        // 실행: 대시보드의 해당 회차에서만 시작을 요청한다.
        await page.goto("/ko/language-learning");
        const row = page.getByTestId("prepared-practice").getByRole("listitem").filter({ hasText: "받아쓰기·해석" });
        await row.getByRole("button", { name: "문제 풀기" }).click();

        // 검증: 같은 회차는 재개하고, 다른 날짜는 화면에 링크만 표시한다.
        if (sameSet) {
            await expect(page).toHaveURL(/\/language-learning\/listening\/session\/702$/);
        } else {
            const alert = row.getByRole("alert");
            await expect(alert).toContainText("같은 유형의 진행 중인 리스닝");
            await expect(alert.getByRole("link")).toHaveAttribute("href", /\/language-learning\/listening\/session\/702$/);
            await expect(page).toHaveURL(/\/ko\/language-learning$/);
        }
        expect(opens).toBe(1);
    });
}
