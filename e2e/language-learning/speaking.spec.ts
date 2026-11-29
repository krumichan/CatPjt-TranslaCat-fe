import { expect, test } from "../fixtures/mock-test";

import { fulfillApiJson, fulfillJson } from "../support/api-mocks";
import {
    LANGUAGE_LEARNING_DASHBOARD,
    LANGUAGE_LEARNING_SPEAKING_DETAIL,
    LANGUAGE_LEARNING_SPEAKING_EVALUATION,
    LANGUAGE_LEARNING_SPEAKING_TURNS,
    mockLanguageLearningBase,
    mockLanguageLearningSpeaking,
} from "../support/language-learning-mocks";
import { mockSpeakingMediaRecorder } from "../support/media-recorder-mock";
import { responseDto } from "../support/mock-data";

const SESSION_DETAIL_URL = "**/api/v1/language-learning/speaking/sessions/301";
const EVALUATION_URL =
    "**/api/v1/language-learning/speaking/sessions/301/evaluation";

test.describe("Language Learning Speaking", () => {
    test.beforeEach(async ({ page }) => {
        await mockLanguageLearningBase(page);
        await mockLanguageLearningSpeaking(page);
    });

    test("LLS-01 Speaking 진입에서 3가지 연습 유형을 먼저 선택한다", async ({ page }) => {
        await page.goto("/language-learning/speaking");
        await expect(page.getByTestId("speaking-start-page")).toBeVisible();
        await expect(page.getByTestId("speaking-mode-READ_ALOUD")).toContainText(/듣고 따라 말하기/);
        await expect(page.getByTestId("speaking-mode-GUIDED")).toContainText(/가이드 말하기/);
        await expect(page.getByTestId("speaking-mode-FREE")).toContainText(/자유 말하기/);

        await page.getByTestId("speaking-mode-FREE").getByRole("button", { name: "이 형식 시작하기", exact: true }).click();
        await expect(page.getByTestId("speaking-topic-mode-keywords")).toHaveAttribute("aria-pressed", "true");
        await expect(page.getByTestId("speaking-keyword-topic-panel")).toContainText("IT");
        await expect(page.getByRole("radio", { name: /AI 먼저/ })).toHaveCount(0);

        await page.getByTestId("speaking-topic-mode-custom").click();
        await expect(page.getByRole("radio", { name: /AI 먼저/ })).toBeAttached();
        await expect(page.getByRole("radio", { name: /내가 먼저/ })).toBeAttached();
        await expect(page.getByRole("radio", { name: /Topic 추천/ })).toBeAttached();
    });

    test("LLS-01A Speaking Topic은 사용자 키워드 기반/자유로 분리하고 회화 목표·AI 역할은 자유 Speaking에만 노출한다", async ({ page }) => {
        await page.goto("/language-learning/speaking");
        await page.getByTestId("speaking-mode-FREE").getByRole("button", { name: "이 형식 시작하기", exact: true }).click();

        await expect(page.getByTestId("speaking-topic-mode-keywords")).toHaveAttribute("aria-pressed", "true");
        await expect(page.getByTestId("speaking-keyword-topic-panel")).toBeVisible();
        await expect(page.getByTestId("speaking-keyword-topic-panel")).toContainText("IT");
        await expect(page.getByTestId("speaking-free-session-details")).toBeVisible();

        await page.getByTestId("speaking-topic-mode-custom").click();
        await expect(page.getByTestId("speaking-custom-topic-panel")).toBeVisible();
        await expect(page.getByTestId("speaking-keyword-topic-panel")).toHaveCount(0);
        await page.getByTestId("speaking-custom-topic-input").fill("호텔 체크인 상황을 연습하고 싶어요");
        await page.getByTestId("speaking-free-goal").fill("예약 정보를 자연스럽게 전달하기");
        await page.getByTestId("speaking-free-persona").fill("호텔 프런트 직원");

        await page.getByTestId("speaking-topic-mode-keywords").click();
        await page.getByTestId("speaking-mode-READ_ALOUD").getByRole("button", { name: "이 형식 시작하기", exact: true }).click();
        await expect(page.getByTestId("speaking-free-session-details")).toHaveCount(0);

        const createRequest = page.waitForRequest((request) =>
            request.url().includes("/language-learning/speaking/sessions") &&
            !request.url().includes("/active") &&
            !request.url().includes("/today/status") &&
            request.method() === "POST",
        );
        await expect(page.getByRole("button", { name: "Speaking 시작" })).toBeEnabled();
        await page.getByRole("button", { name: "Speaking 시작" }).click();
        const payload = (await createRequest).postDataJSON() as {
            practiceMode: string;
            topicId: number | null;
            keywordBasedTopic: boolean;
            customTopic: string | null;
            goal: string | null;
            persona: string | null;
        };
        expect(payload.practiceMode).toBe("READ_ALOUD");
        expect(payload.topicId).toBeNull();
        expect(payload.keywordBasedTopic).toBe(true);
        expect(payload.customTopic).toBeNull();
        expect(payload.goal).toBeNull();
        expect(payload.persona).toBeNull();
    });

    test("LLS-02 진행 중 Session에서 평가 준비도와 6개 학습 보조를 실제 제공한다", async ({ page }) => {
        await page.goto("/language-learning/speaking/301");
        await expect(page.getByTestId("speaking-session-page")).toBeVisible();
        await expect(page.getByText("유효 Turn 5 / 5")).toBeVisible();

        for (const label of [
            "AI 음성 다시 듣기",
            "느리게 듣기",
            "질문 다시 보기",
            "힌트",
            "번역",
            "예시 답안",
        ]) {
            const request = page.waitForRequest(
                (candidate) =>
                    candidate.url().includes("/sessions/301/assistance") &&
                    candidate.method() === "POST",
            );
            await page.getByRole("button", { name: label }).click();
            await request;
        }

        const assistance = page.getByTestId("speaking-assistance-panel");
        await expect(assistance.getByText("AI response 5", { exact: true })).toBeVisible();
        await expect(
            assistance.getByText("친구와 무엇을 할지 나타내는 동사를 떠올려 보세요."),
        ).toBeVisible();
        await expect(assistance.getByText("주말에 무엇을 할 예정인가요?")).toBeVisible();
        await expect(
            assistance.getByText("今週末は友達と映画を観に行く予定です。"),
        ).toBeVisible();
        await expect(
            assistance.getByText(/학습 보조를 6회 사용했습니다/),
        ).toBeVisible();
    });

    test("LLS-02A 자유/가이드 말하기 메모는 입력 직후 새로고침해도 복구된다", async ({ page }) => {
        await page.goto("/language-learning/speaking/301");
        const note = page.getByRole("textbox", { name: "내 메모" });
        await expect(note).toBeVisible();
        await note.fill("장소 → 이유 → 경험 순서로 말하기");
        // No debounce wait: the last input must already be persisted.
        await page.reload();
        await expect(page.getByRole("textbox", { name: "내 메모" })).toHaveValue(
            "장소 → 이유 → 경험 순서로 말하기",
        );
    });

    test("LLS-02B 저장된 메모를 복구하고 비우면 저장값도 제거한다", async ({ page }) => {
        await page.addInitScript(() => {
            localStorage.setItem("language-learning:speaking:note:301", "保存済みのメモ");
        });
        await page.goto("/language-learning/speaking/301");
        const note = page.getByRole("textbox", { name: "내 메모" });
        await expect(note).toHaveValue("保存済みのメモ");
        await note.fill("");
        await expect(note).toHaveValue("");
        expect(await page.evaluate(() => localStorage.getItem("language-learning:speaking:note:301"))).toBeNull();
    });

    test("LLS-02C 저장 실패 시 기존 저장값으로 돌아가지 않고 메모를 편집할 수 있다", async ({ page }) => {
        await page.addInitScript(() => {
            localStorage.setItem("language-learning:speaking:note:301", "old note");
            const originalSetItem = Storage.prototype.setItem;
            Storage.prototype.setItem = function(key, value) {
                if (key.startsWith("language-learning:speaking:note:")) {
                    throw new DOMException("Storage quota exceeded", "QuotaExceededError");
                }
                originalSetItem.call(this, key, value);
            };
        });
        await page.goto("/language-learning/speaking/301");
        const note = page.getByRole("textbox", { name: "내 메모" });
        await expect(note).toHaveValue("old note");
        await note.fill("新しいメモ");
        await expect(note).toHaveValue("新しいメモ");
        expect(await page.evaluate(() => localStorage.getItem("language-learning:speaking:note:301"))).toBe("old note");
    });

    test("LLS-03 마이크 녹음 후 Turn 전송 UI가 동작한다", async ({ page }) => {
        await mockSpeakingMediaRecorder(page);
        await page.goto("/language-learning/speaking/301");
        await expect(page.getByText("마이크 사용 가능")).toBeVisible();
        await page.getByRole("button", { name: "녹음 시작" }).click();
        await expect(page.getByRole("button", { name: "녹음 종료" })).toBeVisible();
        await page.waitForTimeout(1100);
        await page.getByRole("button", { name: "녹음 종료" }).click();
        await expect(page.getByRole("button", { name: "답변 보내기" })).toBeEnabled();
        const upload = page.waitForRequest((request) =>
            request.url().endsWith("/speaking/sessions/301/turns/upload-url") && request.method() === "POST",
        );
        const processTurn = page.waitForRequest((request) =>
            request.url().endsWith("/speaking/sessions/301/turns") && request.method() === "POST",
        );
        await page.getByRole("button", { name: "답변 보내기" }).click();
        expect((await upload).postDataJSON()).toMatchObject({ turnIndex: 6, problemIndex: null, attemptIndex: null });
        expect((await processTurn).headers()["content-type"]).toContain("multipart/form-data");
        await expect(page.getByTestId("speaking-turn-6")).toContainText("新しい回答です。");
    });

    test("LLS-04 Speaking 평가에서 8대 Metric과 Evidence를 표시한다", async ({ page }) => {
        await page.goto("/language-learning/speaking/301/evaluation");
        await expect(page.getByTestId("speaking-evaluation-result")).toBeVisible();
        await expect(page.getByRole("heading", { name: "공통 5대 Skill" })).toBeVisible();
        await expect(page.getByRole("heading", { name: "말하기 3대 스킬" })).toBeVisible();
        const pronunciationMetric = page.getByTestId(
            "speaking-metric-PRONUNCIATION",
        );
        await expect(
            pronunciationMetric.getByRole("heading", {
                name: "발음",
                exact: true,
            }),
        ).toBeVisible();
        await expect(
            page
                .getByTestId("speaking-metric-INTERACTION")
                .getByRole("heading", {
                    name: "대화 능력",
                    exact: true,
                }),
        ).toBeVisible();
        await expect(page.getByText("Evidence phrase").first()).toBeVisible();
        await expect(page.getByText(/학습 보조를 총 5회 사용했습니다/)).toBeVisible();
        await expect(page.getByText("3회", { exact: true })).toBeVisible();
        await expect(page.getByText("1회", { exact: true }).first()).toBeVisible();
    });

    test("LLS-04A evidence 범위는 STT 정확도나 학습능력 백분율로 표시하지 않는다", async ({ page }) => {
        const evaluatedAxes = ["GRAMMAR", "VOCABULARY", "NATURALNESS", "MEANING", "EXPRESSIVENESS", "INTERACTION"];
        const metrics = LANGUAGE_LEARNING_SPEAKING_EVALUATION.metrics.map((metric) =>
            metric.metricType === "PRONUNCIATION" || metric.metricType === "FLUENCY"
                ? { ...metric, state: "NOT_EVALUABLE", score: null, evidenceJson: "[]" }
                : metric,
        );
        await page.route(EVALUATION_URL, (route) => fulfillApiJson(route, responseDto({
            ...LANGUAGE_LEARNING_SPEAKING_EVALUATION,
            metrics,
            pronunciationPracticeJson: "[]",
            evidencePolicyVersion: "speaking-transcript-evidence-v2",
            evidenceSource: "TRANSCRIPT_OBSERVATION",
            evaluatedAxes,
            evaluationCoverage: 0.65,
        })));
        await page.goto("/language-learning/speaking/301/evaluation");
        const notice = page.getByTestId("speaking-evidence-policy");
        await expect(notice).toContainText("원래 평가 가중치의 적용 범위 65%");
        await expect(notice).toContainText("STT 정확도나 학습능력 점수 아님");
    });

    test("LLS-05 Dashboard에서 Writing/Speaking 진행과 Source 필터를 표시한다", async ({ page }) => {
        await page.goto("/language-learning");
        await expect(page.getByTestId("dashboard-activity-writing")).toBeVisible();
        await expect(page.getByTestId("dashboard-speaking-summary")).toBeVisible();
        const trend = page.getByTestId("dashboard-source-trend");
        await expect(trend).toBeVisible();
        await trend.getByRole("combobox").first().selectOption("SPEAKING");
        await expect(trend.getByRole("option", { name: "어휘", exact: true })).toBeAttached();
        await trend.getByRole("combobox").first().selectOption("VOCABULARY");
    });

    test("LLS-06 통합 History에서 User Audio와 Assistance 이력을 포함한 Speaking 상세를 표시한다", async ({ page }) => {
        await page.goto("/language-learning/history");
        await page.getByRole("button", { name: "말하기", exact: true }).click();
        const speakingDetail = page.getByTestId("speaking-history-detail");
        await expect(speakingDetail).toBeVisible();
        await expect(
            speakingDetail.getByRole("heading", {
                name: "週末の予定",
                exact: true,
            }),
        ).toBeVisible();
        await expect(
            speakingDetail.getByRole("heading", { name: "학습 보조 사용 내역" }),
        ).toBeVisible();
        const hintUsage = speakingDetail.getByTestId("history-assistance-HINT");
        await expect(hintUsage.getByText("힌트", { exact: true })).toBeVisible();
        await expect(hintUsage.getByText("2", { exact: true })).toBeVisible();
        const firstTurn = speakingDetail.locator("#history-speaking-turn-401");
        await expect(firstTurn.getByRole("button", { name: "재생" }).first()).toBeVisible();
    });

    test("LLS-07 사용자 설정에 Speaking 목표와 Voice를 표시한다", async ({ page }) => {
        await page.goto("/language-learning/settings#learning-settings");
        await expect(page.getByText("하루 Speaking 목표")).toBeVisible();
        await expect(page.getByText("기본 Speaking Voice")).toBeVisible();
        await expect(page.getByRole("option", { name: "marin" })).toBeAttached();
        await expect(page.getByRole("option", { name: "cedar" })).toBeAttached();
    });

    test("LLS-08 진행 중 Speaking Session을 우선 복구한다", async ({ page }) => {
        await page.route(
            "**/api/v1/language-learning/speaking/sessions/active",
            (route) =>
                fulfillApiJson(
                    route,
                    responseDto(LANGUAGE_LEARNING_SPEAKING_DETAIL),
                ),
        );

        await page.goto("/language-learning/speaking");
        await expect(page.getByText("진행 중인 Session")).toBeVisible();
        const resume = page.getByTestId("speaking-mode-FREE").getByRole("link", { name: "이어서 학습", exact: true });
        await expect(resume).toHaveAttribute("href", /speaking\/301$/);
        // An active session has priority. Other practice modes stay locked until it is resumed or finished.
        await expect(page.getByRole("button", { name: "Speaking 시작", exact: true })).toHaveCount(0);
        await expect(page.getByTestId("speaking-mode-GUIDED").getByRole("button")).toBeDisabled();
    });

    test("LLS-09 TTS 부분 실패 시 AI Text를 유지하고 TTS 재시도를 제공한다", async ({ page }) => {
        const failedTurn = {
            ...LANGUAGE_LEARNING_SPEAKING_TURNS[0],
            status: "PARTIAL_FAILURE",
            failedStage: "TTS",
            assistantAudioUrl: null,
            errorMessage: "TTS provider timeout",
        };
        await page.route(SESSION_DETAIL_URL, (route) =>
            fulfillApiJson(
                route,
                responseDto({
                    ...LANGUAGE_LEARNING_SPEAKING_DETAIL,
                    turns: [failedTurn],
                }),
            ),
        );

        await page.goto("/language-learning/speaking/301");
        await expect(
            page.getByTestId("speaking-turn-1").getByText(failedTurn.assistantText, { exact: true }),
        ).toBeVisible();
        await expect(
            page.getByRole("button", { name: "TTS만 다시 생성" }),
        ).toBeVisible();
    });

    test("LLS-10 NOT_EVALUABLE Metric을 0점으로 표시하지 않는다", async ({ page }) => {
        const metrics = LANGUAGE_LEARNING_SPEAKING_EVALUATION.metrics.map(
            (metric) =>
                metric.metricType === "PRONUNCIATION"
                    ? {
                        ...metric,
                        state: "NOT_EVALUABLE",
                        score: null,
                        notEvaluableReason: "Audio quality insufficient",
                    }
                    : metric,
        );
        await page.route(EVALUATION_URL, (route) =>
            fulfillApiJson(
                route,
                responseDto({
                    ...LANGUAGE_LEARNING_SPEAKING_EVALUATION,
                    metrics,
                }),
            ),
        );

        await page.goto("/language-learning/speaking/301/evaluation");
        const pronunciationCard = page.getByTestId(
            "speaking-metric-PRONUNCIATION",
        );
        await expect(pronunciationCard.getByText("평가 불가")).toBeVisible();
        await expect(
            pronunciationCard.getByText("Audio quality insufficient"),
        ).toBeVisible();
        await expect(pronunciationCard.getByText("0", { exact: true })).toHaveCount(0);
    });

    test("LLS-11 마이크 권한 거부와 브라우저 미지원을 구분한다", async ({ page }) => {
        await mockSpeakingMediaRecorder(page, "denied");
        await page.goto("/language-learning/speaking/301");
        await expect(
            page.getByText(/마이크 권한이 차단되어 있습니다/),
        ).toBeVisible();

        const unsupportedPage = await page.context().newPage();
        await mockLanguageLearningBase(unsupportedPage);
        await mockLanguageLearningSpeaking(unsupportedPage);
        await mockSpeakingMediaRecorder(unsupportedPage, "unsupported");
        await unsupportedPage.goto("/language-learning/speaking/301");
        await expect(
            unsupportedPage.getByText(/이 브라우저는 음성 녹음을 지원하지 않습니다/),
        ).toBeVisible();
        await unsupportedPage.close();
    });

    test("LLS-12 마이크 장치 없음과 사용 중 상태를 구분한다", async ({ page }) => {
        await mockSpeakingMediaRecorder(page, "no-device");
        await page.goto("/language-learning/speaking/301");
        await page.getByRole("button", { name: "마이크 권한 요청" }).click();
        await expect(page.getByText(/사용 가능한 마이크를 찾지 못했습니다/)).toBeVisible();

        const busyPage = await page.context().newPage();
        await mockLanguageLearningBase(busyPage);
        await mockLanguageLearningSpeaking(busyPage);
        await mockSpeakingMediaRecorder(busyPage, "busy");
        await busyPage.goto("/language-learning/speaking/301");
        await busyPage.getByRole("button", { name: "마이크 권한 요청" }).click();
        await expect(
            busyPage.getByText(/다른 앱에서 마이크를 사용 중일 수 있습니다/),
        ).toBeVisible();
        await busyPage.close();
    });

    test("LLS-13 낮은 STT Confidence에서 다시 녹음·평가 제외·오류 신고를 제공한다", async ({ page }) => {
        const lowConfidenceTurn = {
            ...LANGUAGE_LEARNING_SPEAKING_TURNS[0],
            sttConfidence: 0.42,
        };

        await page.route(SESSION_DETAIL_URL, (route) =>
            fulfillApiJson(
                route,
                responseDto({
                    ...LANGUAGE_LEARNING_SPEAKING_DETAIL,
                    turns: [
                        lowConfidenceTurn,
                        ...LANGUAGE_LEARNING_SPEAKING_TURNS.slice(1),
                    ],
                }),
            ),
        );

        await page.goto("/language-learning/speaking/301");

        const turn = page.getByTestId("speaking-turn-1");

        await expect(
            turn.getByText(/음성 인식 신뢰도가 낮습니다/),
        ).toBeVisible();
        await expect(
            turn.getByRole("button", { name: "다시 녹음" }),
        ).toBeVisible();
        await expect(
            turn.getByRole("button", { name: "평가에서 제외" }),
        ).toBeVisible();

        await turn
            .getByRole("button", { name: "STT 오류 신고" })
            .click();

        const reportDialog = page.getByRole("dialog", {
            name: "STT 오류 신고",
        });

        await expect(reportDialog).toBeVisible();
        await reportDialog.getByLabel(/최대 30일 보관/).check();

        const reportRequestPromise = page.waitForRequest(
            (request) =>
                request.url().includes("/stt-reports") &&
                !request.url().includes("/support") &&
                request.method() === "POST",
        );

        await reportDialog
            .getByRole("button", { name: "신고 보내기" })
            .click();

        const reportRequest = await reportRequestPromise;
        const reportBody = reportRequest.postDataJSON();

        expect(reportBody.audioAnalysisConsent).toBe(true);
        expect(reportBody.supportRequested).toBe(false);

        await expect(
            reportDialog.getByText("신고 번호: STT-701", {
                exact: true,
            }),
        ).toBeVisible();

        const supportRequestPromise = page.waitForRequest(
            (request) =>
                request.url().includes("/stt-reports/701/support") &&
                request.method() === "POST",
        );

        await reportDialog
            .getByRole("button", { name: "고객 문의 요청" })
            .click();

        await supportRequestPromise;

        await expect(
            reportDialog.getByText("문의 번호: SUP-701", {
                exact: true,
            }),
        ).toBeVisible();
    });

    test("LLS-14 평가 생성 전 EVALUATION_PENDING을 정상 대기 상태로 처리한다", async ({ page }) => {
        await page.route(EVALUATION_URL, (route) =>
            fulfillJson(
                route,
                {
                    resultCode: 409,
                    message: "Speaking evaluation is pending.",
                    body: { errorCode: "EVALUATION_PENDING" },
                },
                409,
            ),
        );
        await page.route(SESSION_DETAIL_URL, (route) =>
            fulfillApiJson(
                route,
                responseDto({
                    ...LANGUAGE_LEARNING_SPEAKING_DETAIL,
                    session: {
                        ...LANGUAGE_LEARNING_SPEAKING_DETAIL.session,
                        status: "EVALUATING",
                        evaluationStatus: "PENDING",
                    },
                }),
            ),
        );

        await page.goto("/language-learning/speaking/301/evaluation");
        await expect(
            page.getByTestId("speaking-evaluation-pending"),
        ).toBeVisible();
        await expect(page.getByText("Speaking 평가 중")).toBeVisible();
    });

    test("LLS-15 평가 실패 시 Session 기록을 유지하고 평가만 재시도한다", async ({ page }) => {
        await page.route(EVALUATION_URL, (route) =>
            fulfillApiJson(
                route,
                responseDto({
                    ...LANGUAGE_LEARNING_SPEAKING_EVALUATION,
                    status: "FAILED",
                    overallScore: null,
                }),
            ),
        );

        await page.goto("/language-learning/speaking/301/evaluation");
        await expect(page.getByText("평가에 실패했습니다")).toBeVisible();
        const retryRequest = page.waitForRequest(
            (request) =>
                request.url().includes("/evaluation/retry") &&
                request.method() === "POST",
        );
        await page.getByRole("button", { name: "평가 다시 요청" }).click();
        await retryRequest;
    });

    test("LLS-16 평가 기준 미달 시 계속 대화와 평가 없이 종료를 제공한다", async ({ page }) => {
        const shortTurns = LANGUAGE_LEARNING_SPEAKING_TURNS.slice(0, 2).map(
            (turn) => ({ ...turn, durationSeconds: 8 }),
        );
        await page.route(SESSION_DETAIL_URL, (route) =>
            fulfillApiJson(
                route,
                responseDto({
                    ...LANGUAGE_LEARNING_SPEAKING_DETAIL,
                    session: {
                        ...LANGUAGE_LEARNING_SPEAKING_DETAIL.session,
                        completedTurns: 2,
                        totalDurationSeconds: 16,
                    },
                    turns: shortTurns,
                    evaluationEligibility: {
                        ...LANGUAGE_LEARNING_SPEAKING_DETAIL.evaluationEligibility,
                        validUserTurns: 2,
                        validUserSpeechSeconds: 16,
                        validSttTurnRatio: 1,
                        eligible: false,
                        missingRequirements: ["VALID_USER_TURNS", "VALID_USER_SPEECH_SECONDS"],
                    },
                }),
            ),
        );

        await page.goto("/language-learning/speaking/301");
        await expect(page.getByText("유효 Turn 2 / 5")).toBeVisible();
        await expect(
            page.getByRole("button", { name: "계속 대화하기" }),
        ).toBeVisible();
        const completeRequestPromise = page.waitForRequest(
            (request) =>
                request.url().includes("/sessions/301/complete") &&
                request.method() === "POST",
        );
        page.once("dialog", (dialog) => dialog.accept());
        await page.getByRole("button", { name: "평가 없이 종료하기" }).click();
        const completeRequest = await completeRequestPromise;
        expect(completeRequest.postDataJSON()).toEqual({ skipEvaluation: true });
    });

    test("LLS-17 Dashboard Widget 하나가 실패해도 나머지 Widget을 유지한다", async ({ page }) => {
        await page.route("**/api/v1/language-learning/dashboard**", (route) =>
            fulfillApiJson(
                route,
                responseDto({
                    ...LANGUAGE_LEARNING_DASHBOARD,
                    // Intentionally invalid current widget input: a removed legacy field
                    // such as speakingSummary can no longer exercise the boundary.
                    trends: { ...LANGUAGE_LEARNING_DASHBOARD.trends, sourceMetrics: null },
                }),
            ),
        );

        await page.goto("/language-learning");
        await expect(page.getByTestId("dashboard-activity-writing")).toBeVisible();
        await expect(
            page.getByText(/이 위젯을 표시하지 못했습니다/),
        ).toBeVisible();
        await expect(page.getByTestId("language-learning-dashboard")).toBeVisible();
    });

    test("LLS-18 Admin Speaking 설정에서 범위 검증으로 잘못된 저장을 막는다", async ({ page }) => {
        await page.route("**/api/auth/session", (route) =>
            fulfillJson(route, {
                user: {
                    name: "Admin",
                    email: "admin@example.com",
                    image: null,
                    role: "ADMIN",
                    publicId: "admin-e2e",
                    accessToken: "mock-admin-access-token",
                },
                accessToken: "mock-admin-access-token",
                expires: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
            }),
        );

        await page.goto("/settings/admin/language-learning");
        await expect(page.getByTestId("admin-speaking-settings")).toBeVisible();
        const maxGoal = page.getByLabel(/최대 Speaking 목표/);
        await expect(maxGoal).toHaveValue("20");
        await maxGoal.fill("50");
        await expect(page.getByText(/각 기간\/개수 설정을 확인해 주세요/)).toBeVisible();
        await expect(page.getByRole("button", { name: "설정 저장", exact: true })).toBeDisabled();
    });

    test("LLS-19 Mobile viewport에서도 Speaking 핵심 조작을 제공한다", async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        await mockSpeakingMediaRecorder(page);
        await page.goto("/language-learning/speaking/301");

        await expect(page.getByTestId("speaking-session-page")).toBeVisible();
        await expect(page.getByRole("button", { name: "녹음 시작" })).toBeVisible();
        await expect(page.getByRole("button", { name: "종료하고 평가받기" })).toBeVisible();
    });

    test("LLS-20 일본어 Locale에서도 연습 유형 선택 후 Speaking 시작 UI를 표시한다", async ({ page }) => {
        await page.goto("/ja/language-learning/speaking");

        await expect(page.getByTestId("speaking-start-page")).toBeVisible();
        await expect(page.getByTestId("speaking-mode-READ_ALOUD")).toContainText("聞いてリピート");
        await page.getByTestId("speaking-mode-FREE").getByRole("button", { name: "この形式を始める", exact: true }).click();
        await expect(page.getByRole("group", { name: "会話開始方法" })).toHaveCount(0);
        await page.getByTestId("speaking-topic-mode-custom").click();
        await expect(
            page.getByRole("group", { name: "会話開始方法" }),
        ).toBeVisible();
        await expect(page.getByRole("button", { name: "Speakingを開始" })).toBeVisible();
    });

});
