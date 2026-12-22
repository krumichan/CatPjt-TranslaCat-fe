import assert from "node:assert/strict";
import test from "node:test";
import { radioFormat, runningTime } from "../../src/features/listening/radioFormat.ts";

// 준비한 운영 식별자는 같은 날짜의 공개판과 비공개판을 같은 형식으로 분류한다.
test("keeps 30 shorts, 30 podcasts and five original tracks distinct", () => {
    const ids = Array.from({ length: 30 }, (_, n) => {
        const date = new Date(Date.UTC(2026, 11, 23 + n)).toISOString().slice(0, 10).replaceAll("-", "");
        return ["radio-" + date, "radio-podcast-" + String(n + 1).padStart(2, "0")];
    }).flat();
    ids.push(...["a", "b", "c", "d", "e"].map((key) => "radio-" + key));

    // 실행
    const formats = ids.map(radioFormat);

    // 검증
    assert.equal(formats.filter((key) => key === "listeningShorts").length, 30);
    assert.equal(formats.filter((key) => key === "podcast").length, 30);
    assert.equal(formats.filter((key) => key === "home").length, 5);
});

// 준비한 길이의 분과 초가 각 구간의 경계에서 올바르게 바뀌는지 확인한다.
test("shows elapsed minutes and padded seconds", () => {
    const input = [25901, 59999, 60000, 420000, 600000];

    // 실행
    const labels = input.map(runningTime);

    // 검증
    assert.deepEqual(labels, ["0:25", "0:59", "1:00", "7:00", "10:00"]);
});
