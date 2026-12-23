import { test, expect, installMockAuthCookie } from "../fixtures/mock-test";
import { fulfillJson, mockCommonPageDependencies, mockIdleWebSocket } from "../support/api-mocks";
import { responseDto } from "../support/mock-data";
import { TEST_USERS } from "../support/test-users";

test.use({ locale: "ko-KR" });
const episodePage = "/ko/novel/syosetu/novels/n123aa/episode/2";

// 原文取得直後と翻訳完了後を比較するため、同じ行 ID に対して二つの状態のスナップショットを作る。
function readerSnapshot(done: boolean) {
    const segments = Array.from({ length: 5 }, (_, order) => ({
        id: "line" + order, order, paragraphId: "p" + order, paragraphIndex: order,
        startOffset: 0, endOffset: 3, rawJa: "猫だ。", plainJa: "猫だ。",
        ko: done ? "고양이다." : null, status: done ? "SUCCEEDED" : "PENDING", errorCode: null,
    }));

    // 行の状態を準備した後で、完了件数と永続化状態を同じ設定値から返す。
    return {
        revision: "revision1", segmentationVersion: "v1", title: { rawJa: "猫", ja: "猫", ko: null },
        pagerInfo: { prevIdentifier: "1", nextIdentifier: "3", listIdentifier: "n123aa" },
        segments, totalSegments: segments.length, completedSegments: done ? segments.length : 0,
        state: done ? "SUCCEEDED" : "SOURCE_READY", jobId: done ? "job1" : null,
        eventSequence: done ? 2 : 0, durableComplete: done,
    };
}

// 실제 브라우저 재생 이벤트를 기다리되 유료 합성 대신 길이가 알려진 PCM 조각을 사용한다.
// 指定した秒数のモノラル PCM を無音 WAV として生成し、配信用の Base64 文字列を返す。
function fixtureWav(seconds = 12) {
    const pcm = Buffer.alloc(44 + 16000 * 2 * seconds);
    pcm.write("RIFF", 0);
    pcm.writeUInt32LE(pcm.length - 8, 4);
    pcm.write("WAVEfmt ", 8);
    pcm.writeUInt32LE(16, 16);
    pcm.writeUInt16LE(1, 20);
    pcm.writeUInt16LE(1, 22);
    pcm.writeUInt32LE(16000, 24);
    pcm.writeUInt32LE(32000, 28);
    pcm.writeUInt16LE(2, 32);
    pcm.writeUInt16LE(16, 34);

    // ヘッダーでサンプル形式を指定した後で、秒数に対応するデータのバイト数を記録する。
    pcm.write("data", 36);
    pcm.writeUInt32LE(pcm.length - 44, 40);
    return pcm.toString("base64");
}

test.beforeEach(async ({ page, context }) => {
    await installMockAuthCookie(context, "ADMIN");
    await mockCommonPageDependencies(page, TEST_USERS.A, "ADMIN");
    await mockIdleWebSocket(page);
});

test("NOVEL-LISTEN-01 a new episode shows loading panels, then translates once on entry", async ({ page }, info) => {
    // 준비: 원문 응답을 잡아 두고 같은 회차의 저장 번역 조회도 제공한다.
    let starts = 0;
    let releaseSource = () => {};
    const sourceReady = new Promise<void>(resolve => { releaseSource = resolve; });
    await page.route("**/episodes/2/reader", async route => {
        await sourceReady;
        return fulfillJson(route, responseDto(readerSnapshot(starts > 0)));
    });
    await page.route("**/episodes/2/translations", route => {
        starts++;
        expect(route.request().postDataJSON()).toMatchObject({ revision: "revision1", targetLanguage: "ko", retryFailed: false });
        return fulfillJson(route, responseDto(readerSnapshot(true)));
    });

    // 실행 및 검증: 패널을 먼저 보여주고 응답 이후에만 자동 번역한다.
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto(episodePage);
    const loading = page.getByTestId("novel-loading");
    await expect(loading).toHaveAttribute("data-variant", "reader");
    await expect(loading.locator("[aria-hidden=true]")).toHaveCount(2);
    await page.screenshot({ path: info.outputPath("novel-reader-loading.png") });
    releaseSource();
    const state = page.getByTestId("novel-translation-state");
    await expect(loading).toHaveCount(0);
    await expect(state).toHaveAttribute("data-state", "SUCCEEDED");
    await expect(page.getByRole("button", { name: "전체 번역 시작", exact: true })).toHaveCount(0);
    await expect(page.getByLabel("번역 언어", { exact: true })).toHaveCount(0);
    await page.reload();
    await expect(state).toHaveAttribute("data-state", "SUCCEEDED");
    expect(starts).toBe(1);
});

// 원문 대조와 보이스 선택만으로는 유료 합성이 시작되지 않아야 한다.
test("NOVEL-LISTEN-05 PC·모바일 원문 전환과 Fish 1·2 보이스 선택은 합성을 요청하지 않는다", async ({ page }) => {
    let requests = 0;
    await page.route("**/episodes/2/reader", route => fulfillJson(route, responseDto(readerSnapshot(true))));
    await page.route("**/episodes/2/audio", route => {
        requests++;
        return route.abort();
    });

    // 읽기 위치와 언어를 선택하고, 실제 재생을 누르지 않은 채 개인 설정을 바꾼다.
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto(episodePage);
    await expect(page.locator('article p[lang="ko"]')).toHaveCount(5);
    await page.getByRole("button", { name: "원문 보기", exact: true }).click();
    await expect(page.locator('article p[lang="ja"]')).toHaveCount(5);
    await page.getByRole("button", { name: "번역문 보기", exact: true }).click();
    await expect(page.locator('article p[lang="ko"]')).toHaveCount(5);
    // 스크롤할 수 있는 영역과 하단 바의 실제 경계가 겹치면 끝의 여백이 충분해도 본문을 가린다.
    for (const viewport of [{ width: 1366, height: 768 }, { width: 320, height: 710 }]) {
        await page.setViewportSize(viewport);
        await expect(page.locator("[data-novel-dock] footer")).toBeVisible();
        await expect.poll(() => page.locator("article").evaluate(article => {
            const pane = article.closest(".overflow-y-auto");
            const bar = document.querySelector("[data-novel-dock] footer");
            if (!pane || !bar) return false;

            const rect = bar.getBoundingClientRect();
            return pane.getBoundingClientRect().bottom <= rect.top + 1
                && rect.height > 0 && Math.abs(rect.bottom - window.innerHeight) <= 1;
        })).toBe(true);
    }

    // 좁은 화면에서도 본문에서 낭독 모드로 진입할 수 있어야 한다.
    await page.getByRole("button", { name: "들으며 읽기" }).click();
    const dialog = page.getByRole("dialog", { name: "낭독 모드" });
    await dialog.getByRole("button", { name: "낭독 언어" }).click();

    // 두 일본어 보이스가 모두 선택되며 좁은 화면에서도 조작부는 화면 안에 남는다.
    const voice = dialog.getByRole("combobox", { name: "일본어 음성" });
    for (const value of ["qwen-prepared-01", "qwen-prepared-02"]) {
        await voice.selectOption(value);
        await expect(voice).toHaveValue(value);
        await expect(dialog.getByTestId("novel-playback-state")).toHaveAttribute("data-state", "idle");
    }
    expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
    await dialog.getByRole("button", { name: "낭독 모드 닫기" }).click();
    expect(requests).toBe(0);
});

test("NOVEL-LISTEN-02 settings, native playback, bounded busy retry and taps move the active line", async ({ page }, info) => {
    // 준비: 저장 번역과 기본 음성의 거절 한 번, 이후 완성된 WAV를 제공한다.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.route("**/episodes/2/reader", route => fulfillJson(route, responseDto(readerSnapshot(true))));
    const calls: Array<{ voice?: string; language: string; segmentId: string }> = [];
    const wav = fixtureWav();
    await page.route("**/episodes/2/audio", async route => {
        const request = route.request().postDataJSON();
        calls.push(request);
        if (calls.length === 1) {
            await route.fulfill({
                status: 429,
                json: { resultCode: 429, message: "AUDIO_QUEUE_FULL", body: { code: "AUDIO_QUEUE_FULL" } },
            });
            return;
        }
        await fulfillJson(route, responseDto({
            ...request, partCount: 1, audioBase64: wav, contentType: "audio/wav", provider: "openai",
            model: "gpt-4o-mini-tts", audioPolicyVersion: "pronunciation-plain-v1-marin-normal|gpt-4o-mini-tts",
            durationSeconds: 12,
        }));
    });

    // 실행: 개인 설정에서 사용할 수 있는 보이스를 확인하고 원문을 골라도 중앙 재생 전에는 요청이 없다.
    await page.goto("/ko/settings/novel");
    await expect(page.getByLabel("번역 언어", { exact: true })).toHaveValue("ko");
    const voice = page.getByLabel("낭독 보이스");
    await expect(voice.locator("option")).toHaveText(["Marin", "Qwen 1 (Fish 1)", "Qwen 2 (Fish 2)"]);
    await page.goto(episodePage);
    await page.getByRole("button", { name: "OPEN", exact: true }).click();
    await page.getByRole("button", { name: "낭독 모드", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "낭독 모드" });
    const status = dialog.getByTestId("novel-playback-state");
    await expect(dialog.locator('p[lang="ja"]').first()).toContainText("猫だ。");
    await expect(dialog.locator('p[lang="ko"]').first()).toContainText("고양이다.");
    await dialog.getByRole("button", { name: "낭독 언어" }).click();
    expect(calls).toHaveLength(0);
    await dialog.getByRole("button", { name: "재생", exact: true }).click();

    // 검증: 재시도는 같은 원문 선택에만 적용하고 현재 줄과 다음 한 줄만 요청한다.
    await expect(status).toHaveAttribute("data-state", "playing");
    expect(calls.slice(0, 2).map(call => [call.segmentId, call.language, call.voice])).toEqual([
        ["line0", "ja", undefined], ["line0", "ja", undefined],
    ]);
    // 아이콘은 조작 이름을 유지하며 배속과 설명을 푸터에 노출하지 않는다.
    const controls = dialog.getByTestId("novel-playback-controls");
    await expect(controls.getByRole("combobox")).toHaveCount(0);
    for (const text of ["원문", "번역문", "회차 반복", "10", "AI 생성 음성"]) {
        await expect(controls.getByText(text, { exact: true })).toHaveCount(0);
    }
    await expect(dialog.getByText("AI 생성 음성", { exact: true })).toBeVisible();
    const timeline = dialog.getByRole("slider", { name: "재생 위치" });
    await expect(timeline).toBeEnabled();
    await dialog.getByRole("button", { name: "10초 앞으로" }).click();
    await expect.poll(() => timeline.evaluate((input: HTMLInputElement) => input.valueAsNumber)).toBeGreaterThan(9);
    await dialog.getByRole("button", { name: "10초 뒤로" }).click();
    await dialog.getByRole("button", { name: "일시정지" }).click();
    await expect(status).toHaveAttribute("data-state", "paused");
    await dialog.getByRole("button", { name: "한 번 재생" }).click();
    await expect(dialog.getByRole("button", { name: "회차 반복" })).toHaveAttribute("aria-pressed", "true");

    // 검증: 수동 탐색 뒤 이전·이후 줄을 누르면 해당 줄부터 이어 읽는다.
    await dialog.locator('[data-segment-id="line3"]').getByRole("button").click();
    await expect(dialog.locator('[data-segment-id="line3"]')).toHaveAttribute("data-active", "true");
    await dialog.locator('[data-segment-id="line0"]').getByRole("button").click();
    await expect(dialog.locator('[data-segment-id="line0"]')).toHaveAttribute("data-active", "true");
    await page.screenshot({ path: info.outputPath("novel-listening-mobile.png") });
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);
    await page.screenshot({ path: info.outputPath("novel-listening-mobile-dark.png") });
    await dialog.getByRole("button", { name: "낭독 모드 닫기" }).click();
    await expect(dialog).toHaveCount(0);
});



test("NOVEL-LISTEN-04 repeat starts at line one and reuses the prepared audio", async ({ page }) => {
    // 준비: 실제 브라우저에서 짧은 PCM 다섯 조각을 재생하고 음성 요청 수를 기록한다.
    await page.route("**/episodes/2/reader", route => fulfillJson(route, responseDto(readerSnapshot(true))));
    const audioBase64 = fixtureWav(0.75);
    const calls: string[] = [];
    await page.route("**/episodes/2/audio", route => {
        const request = route.request().postDataJSON();
        calls.push(request.segmentId);
        return fulfillJson(route, responseDto({
            ...request, partCount: 1, audioBase64, contentType: "audio/wav", provider: "openai",
            model: "gpt-4o-mini-tts", audioPolicyVersion: "pronunciation-plain-v1-marin-normal|gpt-4o-mini-tts",
            durationSeconds: 0.75,
        }));
    });

    // 실행: 반복을 켜도 대기 상태에서 음성 요청을 시작하지 않는다.
    await page.goto(episodePage);
    await page.getByRole("button", { name: "OPEN", exact: true }).click();
    await page.getByRole("button", { name: "낭독 모드", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "낭독 모드" });
    await dialog.getByRole("button", { name: "한 번 재생" }).click();
    expect(calls).toHaveLength(0);
    await dialog.getByRole("button", { name: "재생", exact: true }).click();

    // 검증: 첫 바퀴가 완료되면 추가 요청 없이 처음 문장부터 다시 읽는다.
    await expect(dialog.locator('[data-segment-id="line4"]')).toHaveAttribute("data-active", "true");
    await expect(dialog.locator('[data-segment-id="line0"]')).toHaveAttribute("data-active", "true");
    expect(calls).toEqual(["line0", "line1", "line2", "line3", "line4"]);
    await dialog.getByRole("button", { name: "낭독 모드 닫기" }).click();
    await expect(dialog).toHaveCount(0);
});

for (const [platform, work, episode] of [
    ["syosetu", "n123aa", "2"],
    ["kakuyomu", "11054822662896759076", "11054822662896857470"],
]) {
    test(`NOVEL-WORD ${platform} 원문·루비 선택과 낭독 복귀`, async ({ page }) => {
        // 준비: 회차·단어장·음성 경계만 고정하고 실제 브라우저의 선택과 재생을 사용한다.
        const sentence = "彼は振り返った。";
        const snapshot = readerSnapshot(true);
        const line = {
            ...snapshot.segments[0], rawJa: sentence, plainJa: sentence, endOffset: sentence.length,
            rubyTokens: [{ text: "振", startOffset: 2, endOffset: 3, reading: "ふ" }],
        };
        const body = { ...snapshot, segments: [line, ...snapshot.segments.slice(1)],
            pagerInfo: { listIdentifier: work, prevIdentifier: null, nextIdentifier: null } };
        await page.route(`**/episodes/${episode}/reader`, route => fulfillJson(route, responseDto(body)));
        const saved: unknown[] = [];
        await page.route("**/wordbook/entries", route => {
            saved.push(route.request().postDataJSON());
            return fulfillJson(route, responseDto({ duplicate: false }));
        });
        await page.route(`**/episodes/${episode}/expression`, route => {
            const { start, end = 7 } = route.request().postDataJSON();
            return fulfillJson(route, responseDto({
                surface: sentence.slice(start, end), lemma: "振り返る", start, end, reading: "ふりかえった",
                meaning: "뒤돌아보다", grammar: "동사의 과거형", example: "振り返る。", translation: "뒤돌아본다.",
            }));
        });
        const audioBase64 = fixtureWav(12);
        await page.route(`**/episodes/${episode}/audio`, route => fulfillJson(route, responseDto({
            ...route.request().postDataJSON(), audioBase64, partCount: 1, contentType: "audio/wav", provider: "openai",
            model: "gpt-4o-mini-tts", durationSeconds: 12,
            audioPolicyVersion: "pronunciation-plain-v1-marin-normal|gpt-4o-mini-tts",
        })));

        // 실행: 읽는 법을 눌러도 후리가나가 섞이지 않은 원문과 기본형이 저장되어야 한다.
        await page.goto(`/learning/novel/${platform}/novels/${work}/episode/${episode}`);
        const ruby = page.locator("[data-novel-source] rt").first();
        await ruby.click();
        await page.getByRole("button", { name: "단어장 등록" }).click();
        await expect(page.getByRole("button", { name: "저장됨" })).toBeVisible();
        expect(saved[0]).toMatchObject({ sourceKind: "NOVEL", sourceLanguage: "ja", targetLanguage: "ko",
            sourceText: "振り返る", context: sentence });
        await page.getByRole("button", { name: "닫기", exact: true }).click();

        // 루비를 가로질러 구문을 선택해도 읽기 글자는 요청 범위에 더하지 않는다.
        const text = page.locator("[data-novel-source]").first();
        const points = await text.evaluate(element => {
            function position(node: Node, offset: number) {
                const range = new Range();
                range.setStart(node, offset);
                range.setEnd(node, offset + 1);
                const box = range.getBoundingClientRect();
                return { x: box.left + 1, y: box.top + box.height / 2 };
            }
            const source = element.querySelector("span")!;
            return [position(source.firstChild!, 0), position(source.lastChild!, 4)];
        });
        await page.mouse.move(points[0].x, points[0].y);
        await page.mouse.down();
        await page.mouse.move(points[1].x, points[1].y, { steps: 12 });
        await page.mouse.up();
        await expect(page.getByRole("heading", { name: "彼は振り返った" })).toBeVisible();
        await page.getByRole("button", { name: "닫기", exact: true }).click();

        // 검증: 낭독 중 길게 누르면 재생만 잠시 멈추고 닫으면 같은 줄부터 이어진다.
        await page.getByRole("button", { name: "OPEN", exact: true }).click();
        await page.getByRole("button", { name: "낭독 모드", exact: true }).click();
        const player = page.getByRole("dialog", { name: "낭독 모드" });
        const status = player.getByTestId("novel-playback-state");
        await player.getByRole("button", { name: "재생", exact: true }).click();
        await expect(status).toHaveAttribute("data-state", "playing");
        await ruby.click({ delay: 550 });
        const lookup = page.getByRole("dialog", { name: "표현 찾기" });
        await expect(lookup).toContainText("뒤돌아보다");
        await expect(status).toHaveAttribute("data-state", "paused");
        await lookup.getByRole("button", { name: "닫기" }).click();
        await expect(status).toHaveAttribute("data-state", "playing");
        await expect(player.locator('[data-segment-id="line0"]')).toHaveAttribute("data-active", "true");
    });
}
