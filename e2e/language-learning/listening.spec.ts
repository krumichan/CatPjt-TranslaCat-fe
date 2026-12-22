import { expect, test } from "../fixtures/mock-test";

import { fulfillApiJson } from "../support/api-mocks";
import {
    LANGUAGE_LEARNING_DASHBOARD,
    LANGUAGE_LEARNING_LISTENING_DAILY_SET,
    LANGUAGE_LEARNING_LISTENING_HISTORY_DETAIL,
    LANGUAGE_LEARNING_LISTENING_RESULT,
    LANGUAGE_LEARNING_LISTENING_SESSION,
    mockLanguageLearningBase,
    mockLanguageLearningListening,
} from "../support/language-learning-mocks";
import { responseDto } from "../support/mock-data";

// 한국어로 작성한 동작과 오류 안내를 검증하므로 실행 PC의 기본 언어를 따르지 않는다.
test.use({ locale: "ko-KR" });

test.describe("Language Learning Listening", () => {
    test.beforeEach(async ({ page }) => {
        await mockLanguageLearningBase(page);
        await mockLanguageLearningListening(page);
    });

    test("LLL-01 Listening 진입만으로 문제를 생성하지 않고 3가지 학습 유형을 표시한다", async ({ page }) => {
        let createCalls = 0;
        page.on("request", (request) => {
            if (request.url().endsWith("/language-learning/listening/daily-sets") && request.method() === "POST") {
                createCalls += 1;
            }
        });

        await page.goto("/ko/language-learning/listening");
        await expect(page.getByTestId("listening-landing-page")).toBeVisible();
        await expect(page.getByTestId("listening-mode-DICTATION")).toContainText(/받아쓰기/);
        await expect(page.getByTestId("listening-mode-COMPREHENSION")).toContainText(/답 고르기/);
        await expect(page.getByTestId("listening-mode-SUMMARY")).toContainText(/핵심 정리/);
        expect(createCalls).toBe(0);
    });

    for (const [mode, tasks] of [
        ["DICTATION", ["DICTATION", "INTERPRETATION"]],
        ["COMPREHENSION", ["COMPREHENSION"]],
        ["SUMMARY", ["SUMMARY"]],
    ] as const) {
        test(`LLL-02-${mode} 선택한 유형만 Daily Set과 Session으로 시작한다`, async ({ page }) => {
            // 初回開始の契約を確認するため、保存済みセットがない利用者を用意する。
            await page.route("**/api/v1/language-learning/listening/today/status", (route) =>
                fulfillApiJson(route, responseDto([])),
            );
            await page.goto("/ko/language-learning/listening");

            const setRequestPromise = page.waitForRequest((request) =>
                request.url().endsWith("/language-learning/listening/daily-sets") &&
                request.method() === "POST",
            );
            const sessionRequestPromise = page.waitForRequest((request) =>
                request.url().endsWith("/language-learning/listening/sessions") &&
                request.method() === "POST",
            );

            await page.getByTestId(`listening-mode-${mode}`).getByRole("button").click();

            const setRequest = await setRequestPromise;
            expect(setRequest.postDataJSON()).toMatchObject({ learningMode: mode });

            const sessionRequest = await sessionRequestPromise;
            const payload = sessionRequest.postDataJSON() as { selectedTaskTypes: string[] };
            expect([...payload.selectedTaskTypes].sort()).toEqual([...tasks].sort());
        });
    }

    test("LLL-03 유형 상태에서 진행 중인 받아쓰기를 이어서 할 수 있다", async ({ page }) => {
        await page.route("**/api/v1/language-learning/listening/sessions/active", (route) =>
            fulfillApiJson(route, responseDto({ active: true, session: LANGUAGE_LEARNING_LISTENING_SESSION })),
        );
        await page.goto("/ko/language-learning/listening");
        const card = page.getByTestId("listening-mode-DICTATION");
        await expect(card).toContainText(/진행 중/);
        await expect(card.getByRole("link")).toHaveAttribute("href", /listening\/session\/702/);
    });

    test("LLL-03C 받아쓰기가 진행 중이어도 준비된 핵심 정리를 시작한다", async ({ page }) => {
        const savedSet = { ...LANGUAGE_LEARNING_LISTENING_DAILY_SET, dailySetId: 704, learningMode: "SUMMARY", readyItemCount: 2 };
        await page.route("**/api/v1/language-learning/listening/today/status", (route) =>
            fulfillApiJson(route, responseDto([
                { learningMode: "DICTATION", dailySetId: 701, latestSessionId: 702, status: "PARTIAL", latestSessionStatus: "IN_PROGRESS", physicalItemCount: 1, readyItemCount: 1, targetItemCount: 2, completed: false },
                { learningMode: "SUMMARY", dailySetId: 704, latestSessionId: null, status: "READY", latestSessionStatus: null, physicalItemCount: 2, readyItemCount: 2, targetItemCount: 2, completed: false },
            ])),
        );
        await page.route("**/api/v1/language-learning/listening/sessions/active", (route) =>
            fulfillApiJson(route, responseDto({ active: true, session: LANGUAGE_LEARNING_LISTENING_SESSION })),
        );
        await page.route("**/api/v1/language-learning/listening/daily-sets/704", (route) =>
            fulfillApiJson(route, responseDto(savedSet)),
        );
        await page.route("**/api/v1/language-learning/listening/sessions", (route) =>
            fulfillApiJson(route, responseDto({ ...LANGUAGE_LEARNING_LISTENING_SESSION, sessionId: 705, dailySetId: 704 })),
        );

        await page.goto("/ko/language-learning/listening");
        await expect(page.getByTestId("listening-mode-DICTATION").getByRole("link")).toHaveAttribute("href", /\/702$/);
        const summary = page.getByTestId("listening-mode-SUMMARY").getByRole("button", { name: "이어서 학습하기" });
        await expect(summary).toBeEnabled();
        const [request] = await Promise.all([
            page.waitForRequest((req) => req.url().endsWith("/listening/sessions") && req.method() === "POST"),
            summary.click(),
        ]);
        expect(request.postDataJSON()).toMatchObject({ dailySetId: 704, selectedTaskTypes: ["SUMMARY"] });
        await expect(page).toHaveURL(/\/listening\/session\/705$/);
    });

    test("LLL-03D 음성 길이 실패는 기존 세트에서 문항 다시 준비를 요청한다", async ({ page }) => {
        const savedSet = {
            ...LANGUAGE_LEARNING_LISTENING_DAILY_SET,
            status: "FAILED",
            failureReason: "AUDIO_TOO_LONG",
            readyItemCount: 0,
            targetItemCount: 1,
            items: [{
                ...LANGUAGE_LEARNING_LISTENING_DAILY_SET.items[0],
                itemIndex: 1, status: "NOT_EVALUABLE", ttsRetryAllowed: false,
            }],
        };
        await page.route("**/api/v1/language-learning/listening/today/status", (route) =>
            fulfillApiJson(route, responseDto([{
                learningMode: "DICTATION", dailySetId: 701, latestSessionId: null, status: "FAILED",
                latestSessionStatus: null, readyItemCount: 0, targetItemCount: 1, completed: false,
                failureReason: "AUDIO_TOO_LONG",
            }])),
        );
        await page.route("**/api/v1/language-learning/listening/daily-sets/701", (route) =>
            fulfillApiJson(route, responseDto(savedSet)),
        );
        await page.route("**/api/v1/language-learning/listening/daily-sets/701/retry-generation", (route) =>
            fulfillApiJson(route, responseDto({ ...savedSet, status: "PARTIAL", failureReason: null })),
        );

        await page.goto("/ko/language-learning/listening");
        const retry = page.getByTestId("listening-mode-DICTATION").getByRole("button", { name: "다시 준비하기" });
        await expect(retry).toBeEnabled();
        const [response] = await Promise.all([
            page.waitForResponse("**/api/v1/language-learning/listening/daily-sets/701/retry-generation"),
            retry.click(),
        ]);
        expect(response.request().method()).toBe("POST");
        expect(response.ok()).toBe(true);
    });

    test("LLL-03A 준비 중 카드에서 문제 생성 수와 음성 준비 수를 분리해 표시한다", async ({ page }) => {
        await page.route("**/api/v1/language-learning/listening/today/status", (route) =>
            fulfillApiJson(route, responseDto([
                { learningMode: "DICTATION", dailySetId: null, latestSessionId: null, status: null, latestSessionStatus: null, completedItemCount: 0, evaluatedItemCount: 0, submittedItemCount: 0, terminalItemCount: 0, answerRevealedItemCount: 0, physicalItemCount: 0, readyItemCount: 0, targetItemCount: 0, completed: false },
                { learningMode: "COMPREHENSION", dailySetId: 703, latestSessionId: null, status: "PARTIAL", latestSessionStatus: null, completedItemCount: 0, evaluatedItemCount: 0, submittedItemCount: 0, terminalItemCount: 0, answerRevealedItemCount: 0, physicalItemCount: 5, readyItemCount: 2, targetItemCount: 5, completed: false },
                { learningMode: "SUMMARY", dailySetId: null, latestSessionId: null, status: null, latestSessionStatus: null, completedItemCount: 0, evaluatedItemCount: 0, submittedItemCount: 0, terminalItemCount: 0, answerRevealedItemCount: 0, physicalItemCount: 0, readyItemCount: 0, targetItemCount: 0, completed: false },
            ])),
        );

        await page.goto("/ko/language-learning/listening");
        const card = page.getByTestId("listening-mode-COMPREHENSION");
        await expect(card).toContainText(/문제 생성 5\/5/);
        await expect(card).toContainText(/음성 준비 2\/5/);
    });

    test("LLL-03B 정답 공개 문항은 학습 완료 수에 포함하고 평가 반영 수와 별도로 설명한다", async ({ page }) => {
        await page.route("**/api/v1/language-learning/listening/today/status", (route) =>
            fulfillApiJson(route, responseDto([
                { learningMode: "DICTATION", dailySetId: 701, latestSessionId: 702, status: "READY", latestSessionStatus: "COMPLETED", completedItemCount: 4, evaluatedItemCount: 4, submittedItemCount: 5, terminalItemCount: 5, answerRevealedItemCount: 1, physicalItemCount: 5, readyItemCount: 5, targetItemCount: 5, completed: true },
                { learningMode: "COMPREHENSION", dailySetId: null, latestSessionId: null, status: null, latestSessionStatus: null, completedItemCount: 0, evaluatedItemCount: 0, submittedItemCount: 0, terminalItemCount: 0, answerRevealedItemCount: 0, physicalItemCount: 0, readyItemCount: 0, targetItemCount: 0, completed: false },
                { learningMode: "SUMMARY", dailySetId: null, latestSessionId: null, status: null, latestSessionStatus: null, completedItemCount: 0, evaluatedItemCount: 0, submittedItemCount: 0, terminalItemCount: 0, answerRevealedItemCount: 0, physicalItemCount: 0, readyItemCount: 0, targetItemCount: 0, completed: false },
            ])),
        );

        await page.goto("/ko/language-learning/listening");
        const card = page.getByTestId("listening-mode-DICTATION");
        await expect(card).toContainText(/학습 완료 5\/5/);
        await expect(card).toContainText(/평가 반영 4\/5/);
        await expect(card).toContainText(/정답 공개 1개/);
        await expect(card).not.toContainText(/진행 4\/5/);
    });

    test("LLL-04 Session에서 제출 전 원문을 노출하지 않고 Reference Audio와 선택 Task를 표시한다", async ({ page }) => {
        await page.goto("/ko/language-learning/listening/session/702");
        await expect(page.getByTestId("listening-session-page")).toBeVisible();
        await expect(page.getByText("明日は友達と映画を見に行きます。", { exact: true })).toHaveCount(0);
        await expect(page.getByText(/받아쓰기/).first()).toBeVisible();
        await expect(page.getByText(/따라 말하기/).first()).toBeVisible();
    });

    test("LLL-05 결과에서 미선택 Task는 숨기고 선택한 Task의 실제 평가 점수를 표시한다", async ({ page }) => {
        await page.goto("/ko/language-learning/listening/session/702/result");
        await expect(page.getByTestId("listening-result-page")).toBeVisible();
        await expect(page.getByTestId("listening-task-result-DICTATION").getByText("88", { exact: true })).toBeVisible();
        await expect(page.getByTestId("listening-task-result-INTERPRETATION")).toHaveCount(0);
        await expect(page.getByTestId("listening-task-result-REPEAT_AFTER_AUDIO")).toContainText(/80/);
    });

    test("LLL-05A 마지막 답안 뒤에는 중간 점수를 숨기고 전체 평가 완료를 기다린다", async ({ page }) => {
        const pending = structuredClone(LANGUAGE_LEARNING_LISTENING_RESULT);
        pending.status = "EVALUATING";
        pending.learnedItemCount = 0;
        pending.evaluatedItemCount = 0;
        pending.averageScore = null;
        pending.attempts[0].status = "EVALUATING";
        pending.attempts[0].overallScore = null;
        pending.attempts[0].coverage = 0;
        pending.attempts[0].tasks = pending.attempts[0].tasks.map((task) =>
            task.status === "NOT_SELECTED"
                ? task
                : { ...task, status: "EVALUATING", evaluation: null }
        );
        let evaluationComplete = false;
        await page.route("**/api/v1/language-learning/listening/sessions/702/result", (route) =>
            fulfillApiJson(route, responseDto(evaluationComplete ? LANGUAGE_LEARNING_LISTENING_RESULT : pending)),
        );

        await page.goto("/ko/language-learning/listening/session/702/result");
        await expect(page.getByTestId("listening-result-evaluation-status")).toBeVisible();
        await expect(page.getByTestId("listening-result-evaluated-count")).toHaveText("0/1");
        await expect(page.getByTestId("listening-result-evaluating-count")).toHaveText("1");
        await expect(page.getByTestId("listening-result-average-score")).toHaveText("—");
        // A later polling response, not a reload or a relaxed assertion, reveals the score.
        evaluationComplete = true;
        await expect(page.getByTestId("listening-result-average-score")).toHaveText("84");
        await expect(page.getByTestId("listening-result-evaluation-status")).toHaveCount(0);
    });

    test("LLL-05B 평가 오류로 제외된 문항은 0점 처리하지 않고 결과 반영 수를 표시한다", async ({ page }) => {
        const partial = structuredClone(LANGUAGE_LEARNING_LISTENING_RESULT);
        partial.evaluatedItemCount = 0;
        partial.learnedItemCount = 0;
        partial.averageScore = null;
        partial.attempts[0].status = "EVALUATED";
        partial.attempts[0].overallScore = 88;
        partial.attempts[0].coverage = 0.5;
        partial.attempts[0].tasks[0].status = "EVALUATED";
        partial.attempts[0].tasks[2].status = "EVALUATION_FAILED";
        partial.attempts[0].tasks[2].evaluation = null;
        partial.attempts[0].tasks[2].evaluationErrorCode = "AI_EVALUATION_FAILED";
        await page.route("**/api/v1/language-learning/listening/sessions/702/result", (route) =>
            fulfillApiJson(route, responseDto(partial)),
        );

        await page.goto("/ko/language-learning/listening/session/702/result");
        await expect(page.getByTestId("listening-result-page")).toBeVisible();
        await expect(page.getByTestId("listening-result-partial-notice")).toContainText(/0문제만 최종 점수에 반영/);
        await expect(page.getByTestId("listening-task-result-REPEAT_AFTER_AUDIO")).toContainText(/평가 실패/);
    });

    test("LLL-06 실패 Task만 평가 Retry한다", async ({ page }) => {
        const failedResult = structuredClone(LANGUAGE_LEARNING_LISTENING_RESULT);
        const task = failedResult.attempts[0].tasks[0];
        task.status = "EVALUATION_FAILED";
        task.evaluation = null;
        task.evaluationErrorCode = "AI_EVALUATION_FAILED";
        await page.route("**/api/v1/language-learning/listening/sessions/702/result", (route) =>
            fulfillApiJson(route, responseDto(failedResult)),
        );
        await page.goto("/ko/language-learning/listening/session/702/result");

        const requestPromise = page.waitForRequest((request) =>
            request.url().includes("/attempts/801/retry-evaluation") &&
            request.method() === "POST",
        );
        await page.getByTestId("listening-task-result-DICTATION").getByRole("button", { name: /평가 다시 시도/ }).click();
        const request = await requestPromise;
        expect(request.postDataJSON()).toMatchObject({ taskType: "DICTATION" });
    });

    test("LLL-07 오류 신고의 Audio 보관 동의는 기본 해제다", async ({ page }) => {
        await page.goto("/ko/language-learning/listening/session/702/result");
        await page.getByTestId("listening-task-result-REPEAT_AFTER_AUDIO").getByRole("button", { name: /오류 신고/ }).click();
        const dialog = page.getByRole("dialog");
        const consent = dialog.getByRole("checkbox");
        await expect(consent).not.toBeChecked();

        const requestPromise = page.waitForRequest((request) =>
            request.url().includes("/responses/903/reports") && request.method() === "POST",
        );
        await dialog.getByRole("button", { name: /신고 보내기/ }).click();
        const request = await requestPromise;
        expect(request.postDataJSON().consentToRetainAudio).toBe(false);
    });

    test("LLL-08 Dashboard에서 통합 능력·학습별 성과·Listening Task/Metric Trend를 표시한다", async ({ page }) => {
        await page.goto("/ko/language-learning");
        // 요약을 간결하게 바꿔도 평가 근거와 점수를 감추지 않는다.
        const summary = page.getByTestId("dashboard-integrated-ability");
        await expect(summary).toBeVisible();
        await expect(summary).toContainText("신뢰도 높음");
        await expect(summary).not.toContainText(/Metric|Sample|HIGH/);
        await expect(page.getByTestId("dashboard-activity-listening")).toBeVisible();
        await expect(page.getByTestId("dashboard-listening-trends")).toBeVisible();
        const trend = page.getByTestId("dashboard-source-trend");
        await trend.getByRole("combobox").first().selectOption("LISTENING");
    });

    test("LLL-09 Dashboard 추천 숨기기는 BE에 위임한다", async ({ page }) => {
        await page.goto("/ko/language-learning");
        const requestPromise = page.waitForRequest((request) =>
            request.url().includes("/recommendations/501/dismiss") && request.method() === "POST",
        );
        await page.getByTestId("dashboard-recommendations").getByRole("button", { name: "추천 숨기기", exact: true }).click();
        await requestPromise;
    });

    test("LLL-10 History에서 Listening 상세와 Audio 보관 상태를 표시한다", async ({ page }) => {
        await page.goto("/ko/language-learning/history");
        await page.getByRole("button", { name: "듣기", exact: true }).click();
        await page.getByTestId("history-activity-LISTENING:702").click();
        await expect(page.getByTestId("listening-history-detail")).toBeVisible();
        await expect(page.getByTestId("listening-history-detail")).toContainText("明日は友達と映画を見に行きます。");
    });

    test("LLL-11 만료 Audio는 재생 버튼 대신 만료 안내를 표시한다", async ({ page }) => {
        const expired = structuredClone(LANGUAGE_LEARNING_LISTENING_HISTORY_DETAIL);
        expired.attempts[0].referenceAudio = {
            available: false,
            expired: true,
            retentionUntil: "2026-08-22T12:00:00",
            deletedAt: "2026-08-22T12:01:00",
        };
        expired.attempts[0].attempt.tasks[2].audioAvailability = {
            available: false,
            expired: true,
            retentionUntil: "2026-08-22T12:00:00",
            deletedAt: "2026-08-22T12:01:00",
        };
        await page.route("**/api/v1/language-learning/history/LISTENING%3A702", (route) =>
            fulfillApiJson(route, responseDto({ activityId: "LISTENING:702", source: "LISTENING", detail: expired })),
        );
        await page.goto("/ko/language-learning/history");
        await page.getByRole("button", { name: "듣기", exact: true }).click();
        await page.getByTestId("history-activity-LISTENING:702").click();
        await expect(page.getByTestId("listening-history-detail")).toContainText(/보관 기간/);
        await expect(page.getByTestId("listening-history-detail").getByRole("button", { name: /Reference Audio/ })).toHaveCount(0);
    });

    test("LLL-11A History Reference Audio의 실패를 표시하고 같은 버튼으로 재시도한다", async ({ page }) => {
        let audioRequests = 0;
        await page.route("**/api/v1/language-learning/listening/items/711/audio", async (route) => {
            if (route.request().method() !== "GET") return route.fallback();
            audioRequests += 1;
            if (audioRequests === 1) {
                await route.fulfill({ status: 503, contentType: "application/json", body: "{}" });
                return;
            }
            await route.fallback();
        });

        await page.goto("/ko/language-learning/history");
        await page.getByRole("button", { name: "듣기", exact: true }).click();
        await page.getByTestId("history-activity-LISTENING:702").click();
        const detail = page.getByTestId("listening-history-detail");
        const play = detail.getByRole("button", { name: /Reference Audio/ });
        await play.click();
        await expect(detail.getByRole("alert")).toContainText(/Reference Audio/);
        await expect(play).toBeEnabled();
        await play.click();
        await expect(detail.locator("audio")).toBeVisible();
        await expect(detail.getByRole("alert")).toHaveCount(0);
        expect(audioRequests).toBe(2);
    });

    test("LLL-11B History Audio를 가져오는 동안 로딩 상태로 중복 클릭을 막는다", async ({ page }) => {
        let release = () => { };
        const gate = new Promise<void>((resolve) => { release = resolve; });
        let audioRequests = 0;
        await page.route("**/api/v1/language-learning/listening/items/711/audio", async (route) => {
            if (route.request().method() !== "GET") return route.fallback();
            audioRequests += 1;
            await gate;
            await route.fallback();
        });

        try {
            await page.goto("/ko/language-learning/history");
            await page.getByRole("button", { name: "듣기", exact: true }).click();
            await page.getByTestId("history-activity-LISTENING:702").click();
            const detail = page.getByTestId("listening-history-detail");
            const requested = page.waitForRequest((request) =>
                request.method() === "GET" && request.url().includes("/listening/items/711/audio"),
            );
            await detail.getByRole("button", { name: /Reference Audio/ }).click();
            await requested;
            await expect(detail.getByRole("button", { name: /Audio 불러오는 중/ })).toBeDisabled();
            expect(audioRequests).toBe(1);
            release();
            await expect(detail.locator("audio")).toBeVisible();
        } finally {
            release();
        }
    });

    test("LLL-12 진행 중 Session은 Server 조회 결과를 기준으로 계속하기를 제공한다", async ({ page }) => {
        await page.route("**/api/v1/language-learning/listening/sessions/active", (route) =>
            fulfillApiJson(
                route,
                responseDto({
                    active: true,
                    session: LANGUAGE_LEARNING_LISTENING_SESSION,
                }),
            ),
        );
        await page.goto("/ko/language-learning/listening");
        const resume = page.getByTestId("listening-mode-DICTATION").getByRole("link", { name: /계속하기/ });
        await expect(resume).toBeVisible();
        await expect(resume).toHaveAttribute("href", /listening\/session\/702/);
    });

    test("LLL-13 Topic/Keyword Hint는 BE가 제공한 Snapshot 내용을 표시한다", async ({ page }) => {
        await page.goto("/ko/language-learning/listening/session/702");
        await page.getByRole("button", { name: /Topic 힌트/ }).click();
        await expect(page.getByTestId("listening-assistance-result")).toContainText("週末の予定");
        await page.getByRole("button", { name: /Keyword 힌트/ }).click();
        await expect(page.getByTestId("listening-assistance-result")).toContainText("友達 · 映画");
    });

    test("LLL-14 SHOW_ANSWER는 확인 후 원문을 공개하고 연습 상태로 표시한다", async ({ page }) => {
        await page.goto("/ko/language-learning/listening/session/702");
        page.once("dialog", (dialog) => dialog.accept());
        await page.getByRole("button", { name: /정답 보기/ }).click();
        await expect(page.getByTestId("listening-revealed-answer")).toContainText("明日は友達と映画を見に行きます。");
        await expect(page.getByTestId("listening-revealed-answer")).toContainText(/공식 평가 제외/);
    });

    test("LLL-15 보관 기간 내 Repeat Audio는 BE Streaming Endpoint로 재생할 수 있다", async ({ page }) => {
        await page.goto("/ko/language-learning/listening/session/702/result");
        const repeat = page.getByTestId("listening-task-result-REPEAT_AFTER_AUDIO");
        const requestPromise = page.waitForRequest((request) =>
            request.url().includes("/language-learning/listening/responses/903/audio") &&
            request.method() === "GET",
        );
        await repeat.getByRole("button", { name: /내 Audio 재생/ }).click();
        await requestPromise;
        await expect(repeat.locator("audio")).toBeVisible();
    });

    test("LLL-15A 결과 화면은 선택한 Task만 표시하고 Reference Audio를 다시 들을 수 있다", async ({ page }) => {
        await page.goto("/ko/language-learning/listening/session/702/result");
        await expect(page.getByTestId("listening-task-result-INTERPRETATION")).toHaveCount(0);
        await expect(page.getByText("표기 정확도")).toBeVisible();

        const player = page.getByTestId("listening-result-reference-audio-711");
        await expect(player.getByText("스크립트", { exact: true })).toBeVisible();
        await expect(player).toContainText(LANGUAGE_LEARNING_LISTENING_HISTORY_DETAIL.attempts[0].sourceText ?? "");
        const requestPromise = page.waitForRequest((request) =>
            request.url().includes("/language-learning/listening/items/711/audio") &&
            request.method() === "GET",
        );
        await player.getByRole("button", { name: /Reference Audio/ }).click();
        await requestPromise;
        await expect(player.locator("audio")).toBeVisible();
    });

    test("리스닝 결과는 문항별 스크립트를 표시하고 만료 음성은 요청하지 않는다", async ({ page }) => {
        // 준비: 원문이 공개된 두 문항 중 두 번째 음성만 보관 기간이 끝났다.
        const original = LANGUAGE_LEARNING_LISTENING_HISTORY_DETAIL.attempts[0];
        const secondAttempt = { ...original.attempt, attemptId: 704, itemId: 712 };
        const expired = {
            ...original, itemId: 712, itemIndex: 2, attempt: secondAttempt, sourceText: "二問目のスクリプトです。",
            referenceAudio: { ...original.referenceAudio, available: false, expired: true },
        };
        await page.route("**/api/v1/language-learning/history/LISTENING%3A702", (route) =>
            fulfillApiJson(route, responseDto({
                activityId: "LISTENING:702", source: "LISTENING",
                detail: { ...LANGUAGE_LEARNING_LISTENING_HISTORY_DETAIL, attempts: [original, expired] },
            })));
        await page.route("**/api/v1/language-learning/listening/sessions/702/result", (route) =>
            fulfillApiJson(route, responseDto({
                ...LANGUAGE_LEARNING_LISTENING_RESULT,
                attempts: [...LANGUAGE_LEARNING_LISTENING_RESULT.attempts, secondAttempt],
            })));
        const requests: string[] = [];
        page.on("request", (request) => {
            if (request.url().includes("/listening/items/") && request.url().endsWith("/audio")) {
                requests.push(request.url());
            }
        });

        // 실행·검증: 원문은 두 문항에 각각 보이고 음성 요청은 사용자 재생으로만 발생한다.
        await page.goto("/ko/language-learning/listening/session/702/result");
        const first = page.getByTestId("listening-result-reference-audio-711");
        const second = page.getByTestId("listening-result-reference-audio-712");
        await expect(first.getByText("스크립트", { exact: true })).toBeVisible();
        await expect(second.getByText("二問目のスクリプトです。")).toBeVisible();
        await expect(second.getByText(/보관 기간/)).toBeVisible();
        await expect(second.getByRole("button")).toHaveCount(0);
        expect(requests).toEqual([]);
    });

    test("LLL-16 Learning Settings에서 Listening 목표와 기본 Task 조합을 저장한다", async ({ page }) => {
        await page.goto("/ko/language-learning/settings#learning-settings");
        const goal = page.getByLabel(/하루 Listening 목표/);
        await expect(goal).toHaveValue("5");
        await goal.fill("7");

        const interpretation = page.getByRole("checkbox", { name: /의미 쓰기/ });
        await page.getByTestId("listening-setting-task-option-INTERPRETATION").click();
        await expect(interpretation).toBeChecked();

        const requestPromise = page.waitForRequest((request) =>
            request.url().endsWith("/language-learning/settings") &&
            request.method() === "PATCH",
        );
        await page.getByRole("button", { name: /설정 저장/ }).click();
        const request = await requestPromise;
        expect(request.postDataJSON()).toMatchObject({
            dailyListeningGoalCount: 7,
            defaultListeningTaskTypes: ["DICTATION", "INTERPRETATION"],
        });
    });

    test("LLL-17 기존 Dashboard Widget isolation 회귀를 유지한다", async ({ page }) => {
        await page.route("**/api/v1/language-learning/dashboard**", (route) =>
            fulfillApiJson(route, responseDto({ ...LANGUAGE_LEARNING_DASHBOARD, trends: { ...LANGUAGE_LEARNING_DASHBOARD.trends, sourceMetrics: null } })),
        );
        await page.goto("/ko/language-learning");
        await expect(page.getByText(/이 위젯을 표시하지 못했습니다/)).toBeVisible();
        await expect(page.getByTestId("dashboard-activity-listening")).toBeVisible();
    });
});
