import assert from "node:assert/strict";
import { test } from "node:test";

import { CaptionStability, changedPixels } from "@/features/screen-translation/captionStability";
import { groupLines, splitText } from "@/features/screen-translation/engine";
import { chooseReading, clearerReading } from "../../public/workers/screen/v1/language.mjs";
import { translationHints } from "../../public/workers/screen/v1/context.mjs";
import { requestFor } from "../../public/workers/screen/v1/metrics.js";

const sample = { language: "ja", x: 1, y: 0, cx: 0.5, cy: 0.5, h: 20, text: "冒険開始", score: 0.99 };

// 여백 조절로 한 글자가 개선되더라도 수량과 언어를 교체할 수 없다.
test("OCR refinement changes only a single letter at a sufficient confidence gain", () => {
    // 준비
    const first = { ...sample, text: "昌険開始", score: 0.87 };
    const counter = { ...sample, text: "討伐 1/6", score: 0.8 };

    // 실행
    const better = clearerReading(first, sample);
    const number = clearerReading(counter, { ...sample, text: "討伐 2/6" });

    // 검증
    assert.equal(better, sample);
    assert.equal(number, counter);
    assert.equal(clearerReading(first, { ...sample, score: 0.88 }), first);
    assert.equal(clearerReading(first, { ...sample, language: "ko" }), first);
    assert.equal(clearerReading(first, { ...sample, text: "冒険終章" }), first);
    assert.equal(clearerReading(first, null), first);
});

// 분수와 조사·단위가 함께 있는 문구는 숫자나 조사를 분리하지 않는다.
test("progress spacing preserves counters, particles, numbers and neutral HUDs", () => {
    // 준비
    const items = ["보상1/6획득", "진행 2/6개", "전체 1/2이 남았다", "HP 250/500", "회복약 3개"];

    // 실행
    const readings = items.map(text => chooseReading({ ko: { text, score: 0.98 } }, true)?.text);

    // 검증
    assert.deepEqual(readings, ["보상 1/6 획득", "진행 2/6개", "전체 1/2이 남았다", undefined, "회복약 3개"]);
    assert.equal(chooseReading({ ja: { ...sample, text: "進行度３／８" } }, true).text, "進行度 ３／８");
});

// 동영상 지정 영역에서만 한 번의 글자 흔들림 또는 누락을 보류한다.
test("dialogue stabilizes for one frame and accepts a real change without hiding progress", () => {
    // 준비
    const state = new CaptionStability();
    const noisy = { ...sample, text: "昌険開始", score: 0.84 };

    // 실행 및 검증
    assert.ok(state.accept([sample]));
    assert.equal(state.accept([noisy]), false);
    assert.equal(state.recheck, true);
    assert.ok(state.accept([sample]));
    assert.equal(state.recheck, false);
    assert.equal(state.accept([noisy]), false);
    assert.ok(state.accept([noisy]));
    assert.equal(state.accept([]), false);
    assert.ok(state.accept([]));
    assert.ok(state.accept([{ ...sample, text: "討伐 1/6" }]));
    assert.ok(state.accept([{ ...noisy, text: "討伐 2/6" }]));
    assert.ok(state.accept([{ ...noisy, text: "村へ戻る" }]));
    assert.ok(new CaptionStability().accept([noisy]));
});

// 한글 조사 뒤에 줄이 바뀐 대사는 하나로 묶고, 짧은 화자와 다음 대사는 개별로 표시한다.
test("grouping restores wrapped dialogue before removing duplicates", () => {
    // 준비
    const first = { ...sample, language: "ko", text: "북쪽 성문에서" };
    const last = { ...first, text: "기다릴게요.", y: 21 };
    const lines = [first, last, { ...first, y: 44 }, { ...last, y: 65 }, { ...sample, y: 87 }];

    // 실행
    const result = groupLines(lines, true);
    const label = groupLines([first, { ...last, h: 38 }], true);

    // 검증
    assert.deepEqual(result.map(v => v.text), ["북쪽 성문에서 기다릴게요.", "冒険開始"]);
    assert.equal(label.length, 2);
    assert.equal(groupLines([first, { ...last, text: "「별도 대사」" }], true).length, 2);
});

// 긴 한국어 설명과 일본어 안내를 자를 때 문장 경계를 찾고 모든 글자를 보존한다.
test("splitting prefers Korean sentence boundaries and respects Unicode limits", () => {
    // 준비
    const source = "준비됐어? 1.5초 뒤에 시작하자! 次の町に行こう。𠮷野";
    const raw = "마을에서 동료를 만나 파티를 만드세요";

    // 실행
    const result = splitText(source, 10);
    const words = splitText(raw, 11);

    // 검증
    assert.equal(result[0], "준비됐어?");
    assert.ok(result.some(chunk => chunk.includes("1.5")));
    assert.equal(result.join(""), source);
    assert.ok(result.every(chunk => Array.from(chunk).length <= 10));
    assert.equal(words[0], "마을에서 동료를 ");
    assert.equal(words.join(""), raw);
});

// 색 한 성분만 달라진 HUD 숫자도 이전 프레임과 구분한다.
test("red and blue text changes are visible without triggering on one noisy pixel", () => {
    // 준비
    const before = new Uint8ClampedArray(16);
    const red = Uint8ClampedArray.of(90, 0, 0, 0, ...before.slice(4));
    const blue = Uint8ClampedArray.of(0, 0, 80, 0, ...before.slice(4));
    const noise = Uint8ClampedArray.of(0, 28, 0, 0, ...before.slice(4));

    // 실행
    const changes = [red, blue, noise, before].map(pixels => changedPixels(before, pixels));

    // 검증
    assert.deepEqual(changes, [true, true, false, false]);
});

// 관용 표현은 해당하는 원문에만 힌트를 주고 다음 요청이나 반대 방향에 넘기지 않는다.
test("local prompts use current idioms and preserve the source and direction", () => {
    // 준비
    const text = "腕に覚えがあるなら、手を貸してくれ。";
    for (const id of ["basic", "game", "quality"]) {
        // 실행
        const first = requestFor(id, { text });
        const next = requestFor(id, { text: "퀘스트를 수락하시겠습니까?", language: "ko" });
        const ask = first.prompt ?? first.messages[0].content;
        const reverse = next.prompt ?? next.messages[0].content;

        // 검증
        assert.ok(ask.includes("실력에 자신이 있다"));
        assert.ok(ask.includes("반말"));
        assert.equal(ask.split(text).length, 2);
        assert.ok(!reverse.includes("실력에 자신") && !reverse.includes("반말") && !reverse.includes("敬体"));
        assert.ok(reverse.includes("Japanese"));
    }
});

// 문체 강제가 불필요한 경우 모델의 기존 입력 형식을 유지한다.
test("neutral menus and Anyder polite lines avoid forcing register", () => {
    // 준비
    const input = "この宝箱を開けますか？";

    // 실행
    const game = requestFor("game", { text: input });
    const hy = requestFor("quality", { text: input });
    const back = translationHints("basic", "회복약을 사용해 줘.", "ko");

    // 검증
    assert.equal(game.prompt, "Translate this from Japanese to Korean:\nJapanese: " + input + "\nKorean:");
    assert.match(hy.messages[0].content, /宝箱 translates to 보물 상자/);
    assert.deepEqual(back.pairs, [["회복약", "回復薬"]]);
    assert.equal(translationHints("basic", "宝箱 報酬 冒険者 回復薬 経験値 所持品", "ja").pairs.length, 4);
    assert.deepEqual(translationHints("game", "今日は本当に助かりました。", "ja"), { pairs: [], style: "" });
});

// 단순 시간 안내에는 추가 표현을 넣지 않는다. 외래어 표기는 올바른 번역 방향에만 적용한다.
test("timers stay neutral and reverse Anyder requests distinguish dungeon transliteration", () => {
    // 준비
    const timer = "制限時間は残り30秒です。";
    const dungeon = "던전 입장까지 10초 남았습니다.";

    // 실행
    const game = requestFor("game", { text: dungeon, language: "ko" });
    const neutral = requestFor("quality", { text: timer });

    // 검증
    assert.ok(game.prompt.startsWith("Glossary:\n던전 => ダンジョン\n\nTranslate"));
    assert.ok(game.prompt.endsWith("Korean: " + dungeon + "\nJapanese:"));
    assert.equal(neutral.messages[0].content,
        "Translate the following text into Korean. Output only the translation without any explanation:\n" + timer);
    assert.deepEqual(translationHints("basic", timer, "ja"), { pairs: [], style: "" });
});
