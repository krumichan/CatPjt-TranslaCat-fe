import assert from "node:assert/strict";
import test from "node:test";
import { Deck } from "../../src/features/listening/deck.ts";

import { findLine, nextStep, selections } from "../../src/features/listening/model.ts";

// 준비한 두 발화 사이에서 자막이 조기에 바뀌지 않아야 한다.
test("caption switches at the next start and handles backward seeks", () => {
    const lines = [{ startMs: 0, endMs: 2300 }, { startMs: 2620, endMs: 4000 }];

    // 실행
    const indexes = [0, 2400, 2619, 2620, 4000, 100].map((ms) => findLine(lines, ms));

    // 검증
    assert.deepEqual(indexes, [0, 0, 0, 1, 1, 0]);
});

// 일본어 재생과 한국어 음성의 전환 순서를 검증한다.
test("support stages do not skip the second Japanese pass", () => {
    const stages = ["original", "meaning", "again"];

    // 실행
    const next = stages.map((step) => nextStep("sandwich", step));

    // 검증
    assert.deepEqual(next, ["meaning", "again", null]);
    assert.equal(nextStep("repeat", "original"), "original");
    assert.equal(nextStep("slow", "original"), "slow");
});

// 현재 시간대의 월드 대사와 계정이 선택한 복습 항목만 노출한다.
test("queue ignores retired lines and preserves episode order", () => {
    const episodes = ["morning", "night"].map((slot) => ({ id: slot, slot, kind: "world", lines: [{}, {}] }));
    const marks = [1, 5].map((line) => ({ episode: "morning", line, kind: "rewind" }));

    // 실행
    const queue = selections(episodes, marks, "world", 21);
    const reviews = selections(episodes, marks, "rewind", 21);

    // 검증
    assert.equal(queue[0].episode.id, "night");
    assert.deepEqual(reviews, [{ episode: episodes[0], line: 1 }]);
    assert.equal(episodes[0].id, "morning");
});

// 가짜 기기 음성으로 대사 완료 이벤트의 순서와 취소 후 뒤늦게 오는 이벤트를 확인한다.
test("cancelled preview cannot advance and rewind stops at the selected line", () => {
    const lines = [{ speaker: "蓮", ja: "駅", ko: "역" }, { speaker: "美奈", ja: "雨", ko: "비" }];
    const queue = [];
    let finished = 0;
    const old = globalThis.window;
    globalThis.window = {
        clearInterval,
        SpeechSynthesisUtterance: class { constructor(text) { this.text = text; } },
        speechSynthesis: { getVoices: () => [], speak: speech => queue.push(speech), cancel() {} },
    };
    globalThis.SpeechSynthesisUtterance = window.SpeechSynthesisUtterance;

    // 실행
    const deck = new Deck({ lines }, 0, () => {}, () => finished++);
    try {
        deck.setSingle(true);
        deck.configure("sandwich", 1);
        deck.preview(1, true);
        deck.play(0);
        queue[0].onend();
        queue[1].onend();
        queue[2].onend();
        queue[3].onend();

        // 검증
        assert.deepEqual(queue.map(item => item.text), ["雨", "駅", "역", "駅"]);
        assert.equal(finished, 1);
    } finally {
        deck.dispose();
        delete globalThis.SpeechSynthesisUtterance;
        if (old === undefined) delete globalThis.window;
        else globalThis.window = old;
    }
});
