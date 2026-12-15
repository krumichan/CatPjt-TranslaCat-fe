import { test, expect, installMockAuthCookie } from "../fixtures/mock-test";
import { fulfillJson, mockCommonPageDependencies, mockIdleWebSocket } from "../support/api-mocks";
import { responseDto } from "../support/mock-data";
import { TEST_USERS } from "../support/test-users";
import { readFileSync } from "node:fs";

test.use({ locale: "ko-KR", viewport: { width: 390, height: 844 } });
test.beforeEach(async ({ page, context }) => {
    await installMockAuthCookie(context, "ADMIN");
    await mockCommonPageDependencies(page, TEST_USERS.A, "ADMIN");
    await mockIdleWebSocket(page);
});

const ep = "/ko/novel/syosetu/novels/n123aa/episode/2";
const unit = (ja: string) => ({ rawJa: ja, ja, ko: null, translatedText: null, targetLanguage: "ja" });
test("Japanese search renders all twenty original cards", async ({ page }, info) => {
    // 원문 결과에 번역 대상 언어가 명시된 실제 목록 형식을 확인한다.
    const items = Array.from({ length: 20 }, (_, i) => ({
        itemId: "i" + i, identifier: "n" + (i + 1) + "aa", rank: null, sourcePosition: i, status: "READY",
        title: unit("星の旅 " + (i + 1)), author: unit("作家"), synopsis: unit("猫の物語。"),
        statusText: unit("完結"), genreText: "", isShortStory: false, arrivalSequence: i + 1, errorCode: null, cached: true,
    }));
    let count = 0;
    await page.route("**/novels/catalog", route => {
        const selector = route.request().postDataJSON();
        expect(selector).toMatchObject({language:"ja", kind:"SEARCH", keyword:"死に戻り"});
        count++;
        return fulfillJson(route, responseDto({ snapshotId:"jp-1", selector, items, eventSequence: 20, state:"SUCCEEDED", total: 20, ready: 20, failed: 0, pageInfo:null }));
    });
    await page.goto("/ja/novel/syosyetu/search/novels?keyword=" + encodeURIComponent("死に戻り") + "&page=1");
    await expect(page.getByTestId("novel-catalog-card")).toHaveCount(20);
    await expect(page.getByTestId("novel-catalog-card").last()).toContainText("星の旅 20");
    expect(count).toBe(1);
    await page.screenshot({path: info.outputPath("incident-search.png")});
});

// 첫 문장만 실패한 회차를 구성하고 이후 정상 문장의 저장 상태를 유지한다.
function snapshot(state: string, eventSequence: number, count = 3) {
    const done = state === "SUCCEEDED";
    const segments = Array.from({ length: count }, (_, order) => ({
        id:"s" + order, order, paragraphId:"p" + order, paragraphIndex:order,
        startOffset:0, endOffset:5, rawJa:"猫が眠る。", plainJa:"猫が眠る。",
        ko:order === 0 && !done ? null : "고양이가 잔다 " + order + ".",
        status:order === 0 && !done ? "FAILED" : "SUCCEEDED",
        errorCode:order === 0 && !done ? "UPSTREAM_ERROR" : null,
    }));
    return { revision:"rev1", segmentationVersion:"v1", title:{ rawJa:"猫", ja:"猫", ko:null }, pagerInfo:null,
        segments, totalSegments:count, completedSegments:count - (done ? 0 : 1), jobId:"job1", state, eventSequence,
        durableComplete:done, recovery:null };
}

test("repair waits for current batch and confirms stored result without a recovery object", async ({ page }, info) => {
    let finish = false, repairs = 0, reads = 0, audio = 0;
    await page.route("**/episodes/2/reader", route => fulfillJson(route, responseDto(snapshot("RUNNING",5))));
    await page.route("**/episodes/2/audio", route => {audio++;return route.abort();});
    await page.route("**/episodes/2/translations/job1", route => {
        reads++;
        return fulfillJson(route, responseDto(repairs ? snapshot("SUCCEEDED",8) : finish ? snapshot("FAILED",6) : snapshot("RUNNING",5)));
    });
    await page.route("**/episodes/2/translations/job1/repair", route => {
        expect(finish).toBe(true);
        expect(route.request().postDataJSON().segmentId).toBe("s0");
        repairs++;
        return fulfillJson(route, responseDto(snapshot("QUEUED",7)));
    });

    // 실제 회차 화면을 열고 사용자의 명시적 입력을 전달한다.
    await page.goto(ep);
    const lines = page.getByTestId("novel-sentence");
    await expect(lines).toHaveCount(3);
    const before = await lines.nth(1).textContent();
    await lines.first().getByRole("button",{name:"이 문장 다시 번역",exact:true}).click();
    await expect(page.getByTestId("novel-repair-state")).toHaveAttribute("data-state","RUNNING");
    const start = reads;
    await expect.poll(()=>reads).toBeGreaterThan(start);
    expect(repairs).toBe(0);
    finish = true;

    await expect(page.getByTestId("novel-repair-state")).toHaveAttribute("data-state","SUCCEEDED");
    await expect(lines.first()).toContainText("고양이가 잔다 0.");
    expect(await lines.nth(1).textContent()).toEqual(before);
    expect(repairs).toBe(1);
    expect(audio).toBe(0);
    await page.screenshot({path: info.outputPath("incident-repair.png")});
});

test("Japanese original voice one survives a service outage despite failed translation", async ({ page }, info) => {
    // 브라우저 오디오 이벤트를 수집한다. 원래 play 동작을 유지한다.
    await page.addInitScript(() => {
        const original = HTMLMediaElement.prototype.play;
        HTMLMediaElement.prototype.play = function () {
            this.addEventListener("playing", () => {document.body.dataset.audioPlaying = "true";},{once:true});
            this.addEventListener("ended", () => {document.body.dataset.audioEnded = "true";},{once:true});
            return original.call(this);
        };
    });
    // 격리 FFmpeg에서 만든 시험 신호다. 사용자 음성과 키는 사용하지 않는다.
    const ogg = readFileSync("e2e/fixtures/novel-tone.ogg").toString("base64");
    let available = false;
    const calls: string[] = [];
    await page.route("**/episodes/2/reader", route => fulfillJson(route, responseDto(snapshot("FAILED",6,1))));
    await page.route("**/episodes/2/audio", route => {
        const req = route.request().postDataJSON();
        calls.push(req.voice + "-" + req.language);
        if (!available) return route.fulfill({status:503,json:{resultCode:503,message:"NOVEL_SHARED_TTS_UNAVAILABLE",body:{code:"NOVEL_SHARED_TTS_UNAVAILABLE"}}});
        return fulfillJson(route, responseDto({...req,partCount:1,audioBase64:ogg,contentType:"audio/ogg",provider:"qwen",cacheDisposition:"GENERATED",
            audioPolicyVersion:"qwen-prepared-01-v1|qwen3-tts-0.6b-base-int4",durationSeconds:0.3}));
    });

    await page.goto("/ko/settings/novel");
    await page.getByLabel("낭독 보이스").selectOption("qwen-prepared-01");
    await page.evaluate(() => {
        const key = Object.keys(localStorage).find(k=>k.startsWith("translacat.novel.") && k.endsWith(".voice"));
        if (!key) throw new Error("Missing preference");
        localStorage.setItem(key,"fish-audio-01");
    });
    // 실제 회차 화면을 열고 사용자의 명시적 입력을 전달한다.
    await page.goto(ep);
    await expect(page.getByTestId("novel-translation-state")).toHaveAttribute("data-state","FAILED");
    await page.getByRole("button",{name:"OPEN",exact:true}).click();
    expect(calls).toHaveLength(0);
    await page.getByRole("button",{name:"낭독 모드",exact:true}).click();
    const dialog = page.getByRole("dialog",{name:"낭독 모드"});
    await expect(dialog.getByRole("button",{name:"낭독 언어"})).toHaveAttribute("aria-pressed","false");
    await dialog.locator('[data-segment-id="s0"]').getByRole("button",{name:/猫/}).click();
    expect(calls).toHaveLength(0);
    await dialog.getByRole("button",{name:"재생",exact:true}).click();
    await expect(dialog).toContainText("음성 서버에서 새 음성을 준비할 수 없습니다");
    expect(calls).toEqual(["qwen-prepared-01-ja"]);
    available = true;
    await dialog.getByRole("button",{name:"다시 시도",exact:true}).click();
    await expect(page.locator("body")).toHaveAttribute("data-audio-playing","true");
    await expect(page.locator("body")).toHaveAttribute("data-audio-ended","true");
    expect(calls).toEqual(["qwen-prepared-01-ja", "qwen-prepared-01-ja"]);
    await page.screenshot({path: info.outputPath("incident-audio.png")});
});
