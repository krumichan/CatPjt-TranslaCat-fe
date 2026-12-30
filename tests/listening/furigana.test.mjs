import assert from "node:assert/strict";
import test from "node:test";
import { annotatedParts, furigana, readingBatches, splitReadings } from "../../src/features/listening/furigana.ts";

test("keeps okurigana and punctuation outside the annotated kanji", () => {
    // 준비
    const text = "で、橋を渡って、右に曲がって、僕はここで降りる。";
    const reading = "で、はしをわたって、みぎにまがって、ぼくはここでおりる。";

    // 실행
    const parts = furigana(text, reading);

    // 검증
    assert.equal(parts.map((part) => part.text).join(""), text);
    assert.deepEqual(parts.filter((part) => part.kana).map(({ text, kana }) => [text, kana]), [
        ["橋", "はし"], ["渡", "わた"], ["右", "みぎ"], ["曲", "ま"], ["僕", "ぼく"], ["降", "お"],
    ]);
});

test("retains the recorded pronunciation across scripts and different readings of one word", () => {
    // 준비
    const text = "今日のバス、今日の電車。";

    // 실행
    const parts = furigana(text, "きょうのばす、こんにちのデンシャ。");

    // 검증
    assert.deepEqual(parts.flatMap((part) => part.kana ?? []), ["きょう", "こんにち", "でんしゃ"]);
    assert.equal(parts.map((part) => part.text).join(""), text);
});

test("keeps unpaired, ambiguous and non-Japanese text intact", () => {
    // 준비
    const cases = [["橋"], ["もういい", "もういい"], ["가나다", "かな"], ["橋を渡る", "はしがわたる"],
        ["木の実", "きののみ"], ["<b>橋</b>", "はし"]];

    // 실행
    const results = cases.map(([text, reading]) => furigana(text, reading));

    // 검증
    assert.deepEqual(results, cases.map(([text]) => [{ text }]));
});

test("uses Sudachi word boundaries and UTF-16 offsets across lines, leaving translations untouched", () => {
    // 준비
    const lines = ["🚌東京駅", "橋を渡る", "🚌東京駅", "한국어", "English", "かな"];
    const batches = readingBatches(lines);
    assert.deepEqual(batches.map((batch) => batch.map(({ text }) => text)), [["🚌東京駅\n橋を渡る"]]);

    // 실행
    const data = splitReadings(batches[0], [[
        { startOffset: 2, surface: "東京", reading: "とうきょう" },
        { startOffset: 4, surface: "駅", reading: "えき" },
        { startOffset: 6, surface: "橋", reading: "はし" },
        { startOffset: 8, surface: "渡る", reading: "ワタル" },
    ]]);

    // 검증
    assert.deepEqual(annotatedParts(lines[0], "🚌とうきょうえき", data.get(lines[0])), [
        { text: "🚌" }, { text: "東京", kana: "とうきょう" }, { text: "駅", kana: "えき" },
    ]);
    assert.deepEqual(annotatedParts(lines[1], "はしをわたる", data.get(lines[1])), [
        { text: "橋", kana: "はし" }, { text: "を" }, { text: "渡", kana: "わた" }, { text: "る" },
    ]);
});

test("keeps the recorded reading on conflict, missing service, invalid offsets and invalid kana", () => {
    // 준비
    const today = { startOffset: 0, surface: "今日", reading: "こんにち" };
    const batch = readingBatches(["今日", "明日"])[0];

    // 실행과 검증
    for (const tokens of [undefined, [], [today], [today, today], [{ ...today, reading: "<b>" }]]) {
        assert.deepEqual(annotatedParts("今日", "きょう", tokens), [{ text: "今日", kana: "きょう" }]);
    }
    for (const invalid of [[], null, [[null]], [[{ ...today, surface: "今日\n明日" }]], [[today, today]]]) {
        assert.equal(splitReadings(batch, invalid).size, 0);
    }
});

test("limits long scripts to the Japanese reading endpoint budgets", () => {
    // 준비
    const lines = Array.from({ length: 48 }, (_, i) => "駅".repeat(700) + i);

    // 실행
    const batches = readingBatches([...lines, "橋".repeat(3001)]);

    // 검증
    assert.ok(batches.length > 1);
    assert.deepEqual(batches.flat(2).flatMap(({ lines }) => lines.map(({ ja }) => ja)), lines);
    for (const batch of batches) {
        assert.ok(batch.length <= 12);
        assert.ok(batch.every(({ text }) => text.length <= 3000));
        assert.ok(batch.reduce((sum, { text }) => sum + text.length, 0) <= 8000);
    }
});

test("keeps original punctuation and full-width spaces when the recorded pauses differ", () => {
    // 준비
    const cases = [
        ["鍵だけ？　何の鍵？", "かぎだけ？なんのかぎ？", ["かぎ", "なん", "かぎ"]],
        ["あ、犬がいる。", "あっ、いぬがいる！", ["いぬ"]],
        ["って聞いたらさ。", "って、きいたらさ。", ["き"]],
    ];

    // 실행과 검증
    for (const [ja, recording, expected] of cases) {
        const parts = furigana(ja, recording);
        assert.equal(parts.map((part) => part.text).join(""), ja);
        assert.deepEqual(parts.filter((part) => part.kana).map((part) => part.kana), expected);
    }
});

test("checks the full recording before resolving adjacent repeated kana", () => {
    // 준비
    const source = "私が画面を共有してたとき？";
    const tokens = [
        { startOffset: 0, surface: "私", reading: "わたくし" },
        { startOffset: 2, surface: "画面", reading: "がめん" },
        { startOffset: 5, surface: "共有", reading: "きょうゆう" },
    ];

    // 실행과 검증
    for (const readings of [undefined, tokens]) {
        const parts = annotatedParts(source, "わたしががめんをきょうゆうしてたとき？", readings);
        assert.deepEqual(parts.filter((p) => p.kana).map((p) => p.kana), ["わたし", "がめん", "きょうゆう"]);
    }
    assert.deepEqual(annotatedParts("行く約束", "いくやくそく").map((p) => p.kana), ["い", undefined, "やくそく"]);
    assert.deepEqual(annotatedParts("行く約束", "ゆくやくそく"), [{ text: "行く約束" }]);
});
