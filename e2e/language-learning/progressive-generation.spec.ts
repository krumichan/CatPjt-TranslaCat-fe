import { expect, test } from "../fixtures/mock-test";
import { fulfillApiJson } from "../support/api-mocks";
import {
    LANGUAGE_LEARNING_DAILY_SET,
    LANGUAGE_LEARNING_LISTENING_ATTEMPT,
    LANGUAGE_LEARNING_LISTENING_ITEM,
    LANGUAGE_LEARNING_LISTENING_SESSION,
    mockLanguageLearningBase,
    mockLanguageLearningListening,
} from "../support/language-learning-mocks";
import { responseDto } from "../support/mock-data";
import type { PracticeQuestion, PracticeSet } from "../../src/types/language-learning/practice";

const question = (order: number): PracticeQuestion => ({
    questionId: 400 + order,
    order,
    questionType: "SINGLE_CHOICE",
    difficulty: "CURRENT",
    complexityBand: 3,
    passageId: `passage-${order}`,
    passageText: `問題${order}の文章です。`,
    prompt: `問題${order}の質問です。`,
    options: [{ key: "A", text: "選択肢A" }, { key: "B", text: "選択肢B" }],
    skillTag: "MAIN_IDEA",
    targetExpression: null,
    reviewTarget: false,
    vocabularyCandidates: [],
    answered: false,
    correct: false,
    canRetry: false,
    attempts: [],
    correctAnswer: [],
    evidenceText: null,
    explanationOrigin: null,
    explanationLearning: null,
});

const practiceSet = (questions: PracticeQuestion[]): PracticeSet => ({
    practiceSetId: 401,
    learningDate: "2026-09-09",
    domain: "READING",
    mode: "COMPREHENSION",
    status: "ACTIVE",
    generationStatus: "GENERATING",
    generatedQuestionCount: questions.length,
    generationFailureMessage: null,
    questionCount: 5,
    answeredCount: 0,
    correctCount: 0,
    officialScore: null,
    complexityBand: 3,
    promptVersion: null,
    metrics: [],
    questions,
});

test.describe("Language Learning progressive generation", () => {
    test.beforeEach(async ({ page }) => { await mockLanguageLearningBase(page); });

    test("Writing exposes the first problem and preserves a draft when the next arrives", async ({ page }) => {
        let append = false;
        const items = LANGUAGE_LEARNING_DAILY_SET.items.map((item) => ({ ...item, canSubmit: true, answered: false, answeredToday: false, attempts: [] }));
        await page.route("**/api/v1/language-learning/writing/daily?**", (route) => fulfillApiJson(route, responseDto({
            ...LANGUAGE_LEARNING_DAILY_SET,
            status: "GENERATING",
            sentenceCount: 5,
            generatedItemCount: append ? 2 : 1,
            generationFailureMessage: null,
            items: items.slice(0, append ? 2 : 1),
        })));
        await page.goto("/language-learning/writing");
        await page.getByTestId("daily-writing-type-translation").getByRole("button").click();
        await expect(page.getByRole("textbox")).toHaveCount(1);
        await page.getByRole("textbox").fill("入力中の解答を保持してください。");
        append = true;
        await expect(page.getByRole("textbox")).toHaveCount(2);
        await expect(page.getByRole("textbox").first()).toHaveValue("入力中の解答を保持してください。");
        await expect(page.getByTestId("generation-progress")).toContainText("문제 준비 2/5");
        await expect(page.getByRole("button", { name: /2개.*평가/ })).toBeDisabled();
    });

    test("Writing retry preserves existing item IDs and the typed answer", async ({ page }) => {
        let retried = false;
        const first = { ...LANGUAGE_LEARNING_DAILY_SET.items[0], canSubmit: true, answered: false, answeredToday: false, attempts: [] };
        const value = () => ({ ...LANGUAGE_LEARNING_DAILY_SET, sentenceCount: 5, status: retried ? "GENERATING" : "PARTIAL", generationFailureMessage: retried ? null : "third-party generation error", items: [first] });
        await page.route("**/api/v1/language-learning/writing/daily?**", (route) => fulfillApiJson(route, responseDto(value())));
        await page.route(`**/api/v1/language-learning/writing/daily/${LANGUAGE_LEARNING_DAILY_SET.dailySetId}/retry-generation`, (route) => { retried = true; return fulfillApiJson(route, responseDto(value())); });
        await page.goto("/language-learning/writing");
        await page.getByTestId("daily-writing-type-translation").getByRole("button").click();
        await page.getByRole("textbox").fill("失敗後も残る解答です。");
        await page.getByRole("button", { name: "나머지 문제 준비 재시도" }).click();
        await expect.poll(() => retried).toBe(true);
        await expect(page.getByRole("textbox")).toHaveValue("失敗後も残る解答です。");
        await expect(page.getByTestId("generation-progress")).toContainText("문제 준비 1/5");
    });

    test("Reading initially waits for one problem, then preserves the current choice during polling", async ({ page }) => {
        let count = 0;
        await page.route("**/api/v1/language-learning/practice/sets/401", (route) => fulfillApiJson(route, responseDto(practiceSet(Array.from({ length: count }, (_, index) => question(index + 1))))));
        await page.goto("/language-learning/reading/session/401");
        await expect(page.getByTestId("generation-progress")).toContainText("문제 준비 0/5");
        count = 1;
        await expect(page.getByText("問題1の質問です。", { exact: true })).toBeVisible();
        const choice = page.getByRole("button", { name: "A 選択肢A", exact: true });
        await choice.click();
        count = 2;
        await expect(page.getByTestId("generation-progress")).toContainText("문제 준비 2/5");
        await expect(page.getByText("問題1の質問です。", { exact: true })).toBeVisible();
        await expect(choice).toHaveClass(/border-blue-500/);
    });

    test("Reading partial failure retries missing problems without clearing an existing choice", async ({ page }) => {
        let retried = false;
        const value = (): PracticeSet => ({ ...practiceSet([question(1)]), generationStatus: retried ? "GENERATING" : "PARTIAL", generationFailureMessage: retried ? null : "provider failure" });
        await page.route("**/api/v1/language-learning/practice/sets/401", (route) => fulfillApiJson(route, responseDto(value())));
        await page.route("**/api/v1/language-learning/practice/sets/401/retry-generation", (route) => { retried = true; return fulfillApiJson(route, responseDto(value())); });
        await page.goto("/language-learning/reading/session/401");
        const choice = page.getByRole("button", { name: "B 選択肢B", exact: true });
        await choice.click();
        await page.getByRole("button", { name: "나머지 문제 준비 재시도" }).click();
        await expect.poll(() => retried).toBe(true);
        await expect(choice).toHaveClass(/border-blue-500/);
        await expect(page.getByText("問題1の質問です。", { exact: true })).toBeVisible();
    });

    test("Reading does not show completion for an answered partial set", async ({ page }) => {
        const first = { ...question(1), answered: true, correct: true, correctAnswer: ["A"], attempts: [{ attemptId: 901, attemptNo: 1, answer: ["A"], correct: true, official: true, submittedAt: "2026-09-09T12:00:00" }] };
        const value = { ...practiceSet([first]), status: "COMPLETED", answeredCount: 1, correctCount: 1 };
        await page.route("**/api/v1/language-learning/practice/sets/401", (route) => fulfillApiJson(route, responseDto(value)));
        await page.goto("/language-learning/reading/session/401");
        await expect(page.getByTestId("generation-progress")).toContainText("문제 준비 1/5");
        await expect(page.getByText("問題1の質問です。", { exact: true })).toBeVisible();
    });

    test("B5 deferred partial Reading keeps published answer and offers no generation retry", async ({ page }) => {
        const first = {
            ...question(1), answered: true, correct: true, correctAnswer: ["A"],
            attempts: [{
                attemptId: 901, attemptNo: 1, answer: ["A"], correct: true,
                official: true, submittedAt: "2026-09-09T12:00:00"
            }]
        };
        await page.route("**/api/v1/language-learning/practice/sets/401", (route) => fulfillApiJson(route,
            responseDto({
                ...practiceSet([first]), mode: "STRUCTURE", generationStatus: "PARTIAL",
                generationFailureMessage: "READING_B5_STRUCTURE_DEFERRED", answeredCount: 1
            })));
        let retried = false;
        await page.route("**/api/v1/language-learning/practice/sets/401/retry-generation", (route) => {
            retried = true;
            return fulfillApiJson(route, responseDto({}));
        });
        await page.goto("/language-learning/reading/session/401");
        await expect(page.getByText("問題1の質問です。", { exact: true })).toBeVisible();
        await expect(page.getByTestId("generation-progress")).toContainText("고급 구조 분석 문제는 품질 점검 중입니다");
        await expect(page.getByRole("button", { name: "나머지 문제 준비 재시도" })).toHaveCount(0);
        expect(retried).toBe(false);
    });

    test("Reading mode card uses server availability before a new STRUCTURE request", async ({ page }) => {
        await page.route("**/api/v1/language-learning/practice/today/status?**", (route) =>
            fulfillApiJson(route, responseDto([])));
        await page.route("**/api/v1/language-learning/practice/today/availability", (route) =>
            fulfillApiJson(route, responseDto([
                { mode: "COMPREHENSION", generationAvailable: true, reason: null },
                { mode: "STRUCTURE", generationAvailable: false, reason: "READING_B5_STRUCTURE_DEFERRED" },
                { mode: "CONTEXT_INFERENCE", generationAvailable: true, reason: null },
            ])));
        let newRequests = 0;
        await page.route("**/api/v1/language-learning/practice/today?**", (route) => {
            newRequests += 1;
            return fulfillApiJson(route, responseDto({}));
        });
        await page.goto("/language-learning/reading");
        const card = page.locator("article").filter({ hasText: "요점·구조 파악" });
        await expect(card).toContainText("기본 B4의 도전 문항도 B5");
        await expect(card.getByRole("button")).toBeDisabled();
        expect(newRequests).toBe(0);
    });

    test("Listening starts with one playable item before the other four are generated", async ({ page }) => {
        await mockLanguageLearningListening(page);
        // 이 흐름은 진행 중인 세션이 없는 사용자가 새 문제를 받는 상황이다.
        await page.route("**/api/v1/language-learning/listening/today/status", (route) =>
            fulfillApiJson(route, responseDto([])));
        await page.route("**/api/v1/language-learning/listening/daily-sets", (route) => fulfillApiJson(route, responseDto({
            dailySetId: 701,
            learningMode: "DICTATION",
            status: "PARTIAL",
            targetItemCount: 5,
            physicalItemCount: 1,
            readyItemCount: 1,
            failureReason: null,
            generationInProgress: true,
            items: [{ itemId: 711, itemIndex: 1, replacementSequence: 0, status: "READY" }],
        })));
        await page.goto("/language-learning/listening");
        const request = page.waitForRequest((value) => value.url().endsWith("/language-learning/listening/sessions") && value.method() === "POST");
        await page.getByTestId("listening-mode-DICTATION").getByRole("button").click();
        expect((await request).postDataJSON()).toMatchObject({ dailySetId: 701 });
        await expect(page).toHaveURL(/listening\/session\/702$/);
    });

    test("Listening preserves slot two's draft when slot one's TTS becomes ready later", async ({ page }) => {
        await mockLanguageLearningListening(page);
        let earlierReady = false;
        const second = { ...LANGUAGE_LEARNING_LISTENING_ATTEMPT, attemptId: 802, itemId: 712, itemIndex: 2 };
        const first = { ...LANGUAGE_LEARNING_LISTENING_ATTEMPT, itemIndex: 1 };
        const value = () => ({ ...LANGUAGE_LEARNING_LISTENING_SESSION, targetItemCount: 5, attachedItemCount: earlierReady ? 2 : 1, dailySetStatus: "PARTIAL", generationInProgress: true, attempts: earlierReady ? [first, second] : [second] });
        await page.route("**/api/v1/language-learning/listening/sessions/702", (route) => fulfillApiJson(route, responseDto(value())));
        await page.route("**/api/v1/language-learning/listening/sessions/702/resume", (route) => fulfillApiJson(route, responseDto(value())));
        await page.route("**/api/v1/language-learning/listening/sessions/702/items/712", (route) => fulfillApiJson(route, responseDto({ ...LANGUAGE_LEARNING_LISTENING_ITEM, itemId: 712, itemIndex: 2, attempt: second })));
        await page.goto("/language-learning/listening/session/702");
        await expect(page.getByTestId("generation-progress")).toContainText("2번 준비됨");
        await expect(page.getByTestId("generation-progress")).toContainText("1번 준비 대기");
        const answer = page.getByTestId("listening-answer-DICTATION").getByRole("textbox");
        await answer.fill("二番の解答です。");
        earlierReady = true;
        await expect(page.getByTestId("generation-progress")).toContainText("문제 준비 2/5");
        await expect(answer).toHaveValue("二番の解答です。");
    });

    test("Listening automatically enters when polling discovers the first READY item", async ({ page }) => {
        await mockLanguageLearningListening(page);
        // 이 흐름은 진행 중인 세션이 없는 사용자가 새 문제를 받는 상황이다.
        await page.route("**/api/v1/language-learning/listening/today/status", (route) =>
            fulfillApiJson(route, responseDto([])));
        let ready = false;
        const value = () => ({
            dailySetId: 701,
            learningMode: "DICTATION",
            status: "GENERATING",
            targetItemCount: 5,
            physicalItemCount: ready ? 1 : 0,
            readyItemCount: ready ? 1 : 0,
            failureReason: null,
            generationInProgress: true,
            items: ready ? [{ itemId: 711, itemIndex: 1, replacementSequence: 0, status: "READY" }] : [],
        });
        await page.route("**/api/v1/language-learning/listening/daily-sets", (route) => fulfillApiJson(route, responseDto(value())));
        await page.route("**/api/v1/language-learning/listening/daily-sets/701", (route) => fulfillApiJson(route, responseDto(value())));
        await page.goto("/language-learning/listening");
        await page.getByTestId("listening-mode-DICTATION").getByRole("button").click();
        ready = true;
        await expect(page).toHaveURL(/listening\/session\/702$/);
    });

    test("Listening waits for missing slots instead of completing after one evaluated item", async ({ page }) => {
        await mockLanguageLearningListening(page);
        let completionRequests = 0;
        page.on("request", (request) => { if (request.url().endsWith("/sessions/702/complete")) completionRequests += 1; });
        const value = { ...LANGUAGE_LEARNING_LISTENING_SESSION, targetItemCount: 5, dailySetStatus: "PARTIAL", generationInProgress: true, attempts: [{ ...LANGUAGE_LEARNING_LISTENING_ATTEMPT, itemIndex: 1, status: "EVALUATED" }] };
        await page.route("**/api/v1/language-learning/listening/sessions/702", (route) => fulfillApiJson(route, responseDto(value)));
        await page.route("**/api/v1/language-learning/listening/sessions/702/resume", (route) => fulfillApiJson(route, responseDto(value)));
        await page.goto("/language-learning/listening/session/702");
        await expect(page.getByTestId("generation-progress")).toContainText("문제 준비 1/5");
        await expect(page).toHaveURL(/listening\/session\/702$/);
        expect(completionRequests).toBe(0);
    });
});

test("Reading 마지막 오답은 해설을 먼저 보여주고 결과에서도 다시 열 수 있다", async ({ page }) => {
    // 준비: 첫 문항은 정답이고 마지막 오답에서 공식 결과가 저장된다.
    await mockLanguageLearningBase(page);
    const first = { ...question(1), answered: true, correct: true };
    const second = question(2);
    const answered = {
        ...second, answered: true, correctAnswer: ["B"], evidenceText: "둘째 문장의 독해 근거입니다.",
        explanationOrigin: "지문은 선택지 B를 지지합니다.",
        attempts: [{ attemptId: 1, attemptNo: 1, answer: ["A"], correct: false, official: true,
            submittedAt: "2026-12-07T00:00:00Z" }],
    };
    let submitted = false;
    await page.route("**/api/v1/language-learning/practice/sets/401", (route) =>
        fulfillApiJson(route, responseDto({
            ...practiceSet([first, submitted ? answered : second]),
            status: submitted ? "COMPLETED" : "ACTIVE", generationStatus: "READY",
            questionCount: 2, answeredCount: submitted ? 2 : 1, correctCount: 1, officialScore: submitted ? 50 : null,
        })));
    await page.route("**/api/v1/language-learning/practice/questions/402/answers", (route) => {
        submitted = true;
        return fulfillApiJson(route, responseDto({ questionId: 402, correct: false, setCompleted: true }));
    });

    // 실행: 두 번째 문항에 오답을 제출한다.
    await page.goto("/ko/language-learning/reading/session/401");
    await page.getByRole("button", { name: /選択肢A/ }).click();
    await page.getByRole("button", { name: "답변 제출" }).click();

    // 검증: 결과로 가기 전에 해설을 읽고, 결과의 번호로 같은 해설을 다시 연다.
    await expect(page.getByText("지문은 선택지 B를 지지합니다.")).toBeVisible();
    await expect(page.getByText("둘째 문장의 독해 근거입니다.", { exact: false })).toBeVisible();
    await expect(page.getByRole("heading", { name: "학습 결과" })).toHaveCount(0);
    await page.getByRole("button", { name: "결과 보기", exact: true }).click();
    await expect(page.getByText("첫 제출 기준 1 / 2문제 정답")).toBeVisible();
    await page.getByRole("button", { name: "2번 해설 보기" }).click();
    await expect(page.getByText("지문은 선택지 B를 지지합니다.")).toBeVisible();
    await page.getByRole("button", { name: "결과로 돌아가기" }).click();
    await expect(page.getByRole("heading", { name: "학습 결과" })).toBeVisible();
});
test("일본어 독해는 먼저 도움을 기록하고 해설에서 후리가나와 문단별 번역을 보여준다", async ({ page }) => {
    // 준비: 두 문단의 일본어 풀이와 보조 자료의 읽기·저장 경계를 모두 흉내 낸다.
    await mockLanguageLearningBase(page);
    const passage = "予約を取りました。\n\n翌日に確認します。";
    const before = { ...question(1), passageText: passage };
    let answered = false;
    let useCount = 0;
    let translationCount = 0;
    const view = () => ({
        learningLanguage: "ja", explanationLanguage: "ko", furiganaUsed: useCount > 0,
        answered, translationAvailable: answered, paragraphs: translationCount ? [
            { source: "予約を取りました。", translation: "예약을 잡았습니다." },
            { source: "翌日に確認します。", translation: "다음 날 확인합니다." },
        ] : null,
    });
    await page.route("**/api/v1/language-learning/practice/sets/401", (route) =>
        fulfillApiJson(route, responseDto({
            ...practiceSet([answered ? {
                ...before, answered: true, correct: true, correctAnswer: ["A"],
                attempts: [{ attemptId: 11, attemptNo: 1, answer: ["A"], correct: true, official: true,
                    submittedAt: "2026-12-07T00:00:00Z" }],
            } : before]),
            questionCount: 1, answeredCount: answered ? 1 : 0, correctCount: answered ? 1 : 0,
            generationStatus: "READY", status: answered ? "COMPLETED" : "ACTIVE",
            officialScore: answered ? 95 : null,
        })));
    const route = "**/api/v1/language-learning/practice/sets/401/questions/401/study";
    await page.route(route, (request) => fulfillApiJson(request, responseDto(view())));
    await page.route(route + "/furigana", (request) => {
        useCount += 1;
        return fulfillApiJson(request, responseDto(view()));
    });
    await page.route(route + "/translations", (request) => {
        translationCount += 1;
        return fulfillApiJson(request, responseDto(view()));
    });
    await page.route("**/api/v1/text-readings/japanese", (request) => {
        const texts: string[] = request.request().postDataJSON().texts;
        const readings = texts.map((text) => text.startsWith("予約")
            ? [{ startOffset: 0, surface: "予約", reading: "よやく" }]
            : text.startsWith("翌日") ? [{ startOffset: 0, surface: "翌日", reading: "よくじつ" }] : []);
        return fulfillApiJson(request, responseDto(readings));
    });
    await page.route("**/api/v1/language-learning/practice/questions/401/answers", (request) => {
        answered = true;
        return fulfillApiJson(request, responseDto({ questionId: 401, correct: true, setCompleted: true }));
    });

    // 실행: 표시·숨김을 반복한 다음 첫 답안을 제출한다.
    await page.goto("/ko/language-learning/reading/session/401");
    const passageRegion = page.getByRole("region", { name: "독해 지문" });
    await expect(passageRegion.locator("rt")).toHaveCount(0);
    await passageRegion.getByRole("button", { name: "후리가나 표시" }).click();
    await expect(passageRegion.locator("rt").first()).toHaveText("よやく");
    await passageRegion.getByRole("button", { name: "후리가나 숨기기" }).click();
    await expect(passageRegion.locator("rt")).toHaveCount(0);
    await passageRegion.getByRole("button", { name: "후리가나 표시" }).click();
    await page.getByRole("button", { name: /選択肢A/ }).click();
    await page.getByRole("button", { name: "답변 제출" }).click();

    // 검증: 해설에서는 무료 읽기 표기가 자동으로 보이고, 번역은 문단마다 대응한다.
    await expect(passageRegion.getByRole("button", { name: "후리가나 표시" })).toHaveCount(0);
    await expect(passageRegion.locator("rt").first()).toHaveText("よやく");
    expect(translationCount).toBe(0);
    await passageRegion.getByRole("button", { name: "문단별 번역 보기" }).click();
    await expect(passageRegion.getByText("예약을 잡았습니다.")).toBeVisible();
    await expect(passageRegion.getByText("다음 날 확인합니다.")).toBeVisible();
    expect(useCount).toBe(1);
    expect(translationCount).toBe(1);
});
