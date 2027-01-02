import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { test } from "node:test";

import { nextBatch } from "@/features/screen-translation/areaAi";
import { phraseKey } from "@/features/screen-translation/engine";
import { hit, update } from "@/features/screen-translation/geometry";
import { activeRules, cleanRules, readPresets, writePreset } from "@/features/screen-translation/regions";

// 준비용 가로 5칸, 세로 2칸의 서로 떨어진 배치를 만든다.
function layout() {
    return Array.from({ length: 10 }, (_, i) => ({
        id: i + 1, name: "대사" + i, mode: "local", priority: "normal", original: true, font: 0,
        x: i % 5 / 5, y: i < 5 ? 0 : 0.5, w: 0.18, h: 0.4,
    }));
}

test("사용자 정의 영역은 1~10개이고, 잘못된 영역을 전체 화면으로 대체하지 않는다", () => {
    // 준비
    const areas = layout();
    const broken = [{ mode: "external" }, { name: " " }, { priority: "constructor" }, { x: NaN },
        { y: -1 }, { x: 0.95 }, { font: 90 }, { id: 11 }, { w: 0 }, { name: "대사1" }, { id: 2 }];

    // 실행
    const rejected = broken.map(p => cleanRules([{ ...areas[0], ...p }, areas[1]]));

    // 검증
    assert.ok(rejected.every(result => result === null));
    assert.deepEqual(cleanRules(areas), areas);
    assert.equal(cleanRules([]), null);
    assert.equal(cleanRules([...areas, areas[0]]), null);
    assert.equal(cleanRules([{ ...areas[0], mode: "off", w: 0.3 }, { ...areas[1], mode: "ai" }]), null);
    assert.ok(cleanRules([{ ...areas[0], w: 0.2 }, areas[1]]));
});

test("게임별 저장은 계정으로 분리하고 화면·문구·동의를 제거한다", () => {
    // 준비
    const cache = new Map();
    const storage = { getItem: k => cache.get(k), setItem: (k, value) => cache.set(k, value) };
    const areas = layout();

    // 실행
    writePreset(storage, "a", "A", areas);
    writePreset(storage, "a", "B", areas);
    writePreset(storage, "a", " A ", [{ ...areas[0], name: "채팅", mode: "ai", text: "private", approved: true }]);
    const before = readPresets(storage, "a");
    const left = writePreset(storage, "a", "B");

    // 검증
    assert.deepEqual(before.map(p => p.game), ["A", "B"]);
    assert.deepEqual(left, [{ game: "A", areas: [{ ...areas[0], name: "채팅", mode: "ai" }] }]);
    assert.deepEqual(readPresets(storage, "b"), []);
    assert.throws(() => writePreset(storage, "a", "A", []));
    assert.deepEqual(readPresets(storage, "a"), left);
    assert.throws(() => readPresets({ getItem: () => "{" }, "a"));
});

test("영역 이동·크기 조정은 원본 비율을 사용하고 경계를 넘지 않는다", () => {
    // 준비
    const box = { x: 0.25, y: 0.25, w: 0.5, h: 0.5 };
    const mode = hit(box, [0.25, 0.25], 0.01, 0.01);

    // 실행
    const moved = update({ before: box, mode: "move", start: [0.5, 0.5] }, [-1, 2]);
    const resized = update({ before: box, mode }, [0, 0]);

    // 검증
    assert.deepEqual(moved, { ...box, x: 0, y: 0.5 });
    assert.deepEqual(resized, { x: 0, y: 0, w: 0.75, h: 0.75 });
});

test("인식 제외·우선순위와 같은 문구의 AI 및 서버 전달 범위를 구분한다", () => {
    // 준비
    if (!globalThis.crypto) globalThis.crypto = webcrypto;
    const rules = layout().slice(0, 5);
    ["off", "ruby", "local", "server", "ai"].forEach((mode, i) => { rules[i].mode = mode; });
    rules[1].priority = "slow";
    rules[2].priority = "fast";
    const phrases = rules.map(rule => ({ rule, zone: "focus", text: "朝", language: "ja", ruby: [] }));

    // 실행
    const sorted = activeRules(rules);
    const batch = nextBatch(phrases, "ko", new Map(), 4000);

    // 검증
    assert.deepEqual(sorted.map(a => a.mode), ["local", "server", "ai", "ruby"]);
    assert.equal(new Set(phrases.map(phraseKey)).size, 5);
    assert.equal(nextBatch(phrases.slice(0, 4), "ko", new Map(), 4000), null);
    assert.deepEqual(batch.request.segments, [{ id: "1", text: "朝" }]);
    assert.equal(nextBatch(phrases, "ja", new Map(), 4000), null);
});
