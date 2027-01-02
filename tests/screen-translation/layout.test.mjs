import assert from "node:assert/strict";
import { test } from "node:test";
import { readPresets, writePreset } from "@/features/screen-translation/regions";
import {
    autoLayout, changeBox, collisions, inside, nudge, placements, restoreLayout,
} from "@/features/screen-translation/outputLayout";

// 기존 버전의 저장 형식과 인식 제외 영역을 포함한 합성 배치를 만든다.
function example() {
    return ["server", "ai", "off"].map((mode, i) => ({
        id: i + 1, name: "area" + i, mode, priority: "normal", original: true, font: 24,
        x: 0.05, y: 0.1 + 0.3 * i, w: 0.4, h: 0.2,
    }));
}

// 브라우저의 계정별 저장 값을 독립된 메모리로 대체한다.
function storage() {
    const rows = new Map();
    return { getItem: key => rows.get(key), setItem: (key, value) => rows.set(key, value) };
}

test("구 프리셋은 자동 배치로 열리고 원본 위치는 인식 범위를 그대로 따른다", () => {
    // 준비
    const cache = storage();
    const areas = example();
    cache.setItem("tc:screen:regions:v1:one", JSON.stringify([{ game: "legacy", areas }]));

    // 실행
    const [saved] = readPresets(cache, "one");
    const layout = restoreLayout(saved.layout, saved.areas);
    const boxes = placements(saved.areas, layout.boxes);

    // 검증
    assert.deepEqual(layout, autoLayout);
    assert.deepEqual(boxes.map(box => box.id), [1, 2]);
    assert.deepEqual(boxes[0], { id: 1, x: 0.05, y: 0.1, w: 0.4, h: 0.2 });
    assert.deepEqual(saved.areas, areas);
});

test("게임의 결과 위치만 저장하고 승인과 캡처 정보는 복원하지 않는다", () => {
    // 준비
    const cache = storage();
    const areas = example();
    const box = { id: 1, x: 0.5, y: 0.2, w: 0.48, h: 0.5 };
    const layout = { mode: "original", approved: true, boxes: [{ ...box, text: "secret" }] };

    // 실행
    writePreset(cache, "a", "game", areas, layout);
    const [saved] = readPresets(cache, "a");
    writePreset(cache, "a", "game", areas, { ...layout, mode: "auto" });
    const [next] = readPresets(cache, "a");

    // 검증
    assert.deepEqual(saved.areas, areas);
    assert.deepEqual(saved.layout, { mode: "original", boxes: [box] });
    assert.deepEqual(next.layout, { mode: "auto", boxes: [box] });
    assert.deepEqual(readPresets(cache, "b"), []);
});

test("결과 편집과 초기화는 OCR 경계와 다른 결과 좌표를 바꾸지 않는다", () => {
    // 준비
    const areas = example();
    const changed = { x: 0.54, y: 0.05, w: 0.45, h: 0.65 };

    // 실행
    const boxes = changeBox([], areas[0], changed);
    const moved = placements(areas, boxes);
    const reset = changeBox(boxes, areas[0], areas[0]);

    // 검증
    assert.deepEqual(areas, example());
    assert.deepEqual(moved[0], { ...changed, id: 1 });
    assert.deepEqual(moved[1], placements(areas, [])[1]);
    assert.deepEqual(reset, []);
    assert.ok(inside(nudge(changed, 2, -1, false)));
    assert.ok(inside(nudge(changed, 2, 2, true)));
    assert.ok(inside(nudge(changed, -1, -1, true)));
});

test("잘못된 결과 배치만 무시하고 다른 게임과 인식 설정을 유지한다", () => {
    // 준비
    const areas = example();
    const box = { id: 1, x: 0.5, y: 0.2, w: 0.4, h: 0.2 };
    const invalid = [[box, box], [{ ...box, x: -1 }], [{ ...box, id: 3 }], [{ ...box, w: NaN }],
        [{ ...box, id: 8 }], [{ ...box, h: 0 }], [{ ...areas[1], id: 1 }]];

    // 실행
    const fallback = invalid.map(boxes => restoreLayout({ mode: "original", boxes }, areas));
    const bad = collisions(placements(areas, invalid.at(-1)));

    // 검증
    assert.ok(fallback.every(layout => layout.mode === "auto" && layout.boxes.length === 0));
    assert.deepEqual(bad, [1, 2]);
    assert.deepEqual(areas, example());
});
