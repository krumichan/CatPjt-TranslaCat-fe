import assert from "node:assert/strict";
import test from "node:test";
import { furigana } from "../../src/features/listening/furigana.ts";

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
