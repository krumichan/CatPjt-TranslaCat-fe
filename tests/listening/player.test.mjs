import assert from "node:assert/strict";
import test from "node:test";
import { Deck } from "../../src/features/listening/deck.ts";
import { decodeCatalog } from "../../src/features/listening/broadcast.ts";

import { findLine, nextStep, reviewable, selections } from "../../src/features/listening/model.ts";

// 허용 출처를 바꿔도 같은 파일·대사만 연결하고 잘못된 출처로는 기록을 만들지 않는다.
test("review matches the configured public asset origin without trusting catalog URLs", () => {
    // 준비
    const origin = "https://media.example.org";
    const ep = { id: "radio-a", lines: [], audio: "/listening-assets/radio-a_12.m4a" };
    const server = { ...ep, audio: origin + ep.audio };

    // 실행
    const matching = reviewable([ep], [server], origin + "/");
    const other = reviewable([ep], [server], "https://other.example.org");

    // 검증
    assert.deepEqual(matching, [ep]);
    assert.deepEqual(other, []);
    for (const bad of ["", "http://media.example.org", origin + "/other", "https://user@media.example.org"]) {
        assert.deepEqual(reviewable([ep], [{ ...server, audio: bad + ep.audio }], bad), []);
    }
});

// 두 음성판과 이전 배포의 대사 인덱스가 섞이지 않아야 한다.
test("study uses only the matching published edition and line numbers", () => {
    // 준비
    const line = { speaker: "蓮", ja: "そうだね", startMs: 1000, endMs: 2300 };
    const ep = { id: "radio-a", lines: [line], audio: "/listening-assets/a.m4a" };
    const server = { ...ep, audio: "https://translacat.vercel.app" + ep.audio };
    const fish = { ...ep, audio: "/api/listening/private/a.m4a" };

    // 실행
    const valid = reviewable([ep, fish], [server]);
    const shifted = reviewable([ep], [{ ...server, lines: [{ ...line, startMs: 5 }] }]);

    // 검증
    assert.deepEqual(valid, [ep]);
    assert.deepEqual(shifted, []);
    assert.deepEqual(reviewable([ep], []), []);
    assert.deepEqual(reviewable([ep], [{ ...server, audio: server.audio + "2" }]), []);
});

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

// 회차 반복 중에는 처음으로 돌아가고 해제하면 한 번만 다음 회차로 넘어간다.
test("episode loop restarts at zero without changing the queue or replaying a preview", () => {
    // 준비
    const old = globalThis.window;
    globalThis.window = { setInterval: () => 1, clearInterval() {} };
    const audio = {
        currentTime: 0, play: async () => {}, pause() {}, load() {}, removeAttribute() {},
    };
    const lines = [{ startMs: 120, endMs: 900 }, { startMs: 1000, endMs: 2300 }];
    let finished = 0;
    let frame;
    const deck = new Deck({ audio: "/demo.m4a", lines }, 1, (value) => { frame = value; },
        () => finished++, audio);
    try {
        // 실행: 마지막 문장에서 켜도 재생 위치가 변하지 않아야 한다.
        deck.play(1);
        deck.configure("normal", 1.15, true);
        assert.equal(audio.currentTime, 1);
        const staleEnd = audio.onended;
        staleEnd();
        staleEnd();

        // 검증: 이전 종료 이벤트는 무시하고 새 반복은 같은 속도로 시작한다.
        assert.equal(finished, 0);
        assert.equal(frame.index, 0);
        assert.equal(audio.currentTime, 0);
        assert.equal(audio.playbackRate, 1.15);
        deck.preview(1, false);
        audio.onended();
        assert.equal(frame.playing, false);
        assert.equal(finished, 0);

        // 해제 이후에는 기존 연속 재생 순서를 따른다.
        deck.play(0);
        deck.configure("normal", 1, false);
        audio.onended();
        assert.equal(finished, 1);
    } finally {
        deck.dispose();
        if (old === undefined) delete globalThis.window;
        else globalThis.window = old;
    }
});

// 공개판과 보호판 모두 기존 다섯 회차와 날짜형 회차 일곱 개를 담을 수 있어야 한다.
test("two editions accept twelve broadcasts including seven dated episodes", () => {
    const ids = ["radio-a", "radio-b", "radio-c", "radio-d", "radio-e",
        ...Array.from({ length: 7 }, (_, day) => "radio-202612" + (day + 23))];
    const episodes = ids.map((id) => ({
        id, file: id + "-" + "a".repeat(64) + ".m4a",
        title: "라디오", jaTitle: "ラジオ", level: "N4", durationMs: 1000,
        lines: [{ startMs: 0, endMs: 900, ja: "雨", ko: "비", reading: "あめ", speaker: "蓮" }],
    }));

    // 같은 날짜형 ID가 두 음성판에서 각각 올바른 미디어 경로를 사용한다.
    const standard = decodeCatalog({ edition: "standard", episodes }, "standard");
    const fish = decodeCatalog({ edition: "fish", episodes }, "fish");

    assert.deepEqual(standard.map(({ id }) => id), ids);
    assert.deepEqual(fish.map(({ id }) => id), ids);
    assert.equal(standard.at(-1).audio, "/listening-assets/" + episodes.at(-1).file);
    assert.equal(fish.at(-1).audio, "/api/listening/private/" + episodes.at(-1).file);
});
