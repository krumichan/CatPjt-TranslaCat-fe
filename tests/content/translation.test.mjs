import assert from "node:assert/strict";
import test from "node:test";

import { fullTranslation, mergeSegment, planText, readProblem, readResult } from "@/features/content/model";
import { contentCopy } from "@/features/content/messages";

// 스칼라 위치는 UTF-16 인덱스와 다르다. 구간 사이의 원문만 그대로 남겨야 한다.
test("emoji, whitespace, unchanged links and CRLF survive copying", () => {
    const plan = planText(" 🙂Hi \r\n\r\nhttps://x.test \r");
    const value = {
        status: "complete", detectedLanguage: "en", warnings: [],
        segments: [
            { id: "p001", start: 1, end: 4, state: "translated", translation: "🙂안녕", error: null },
            { id: "p002", start: 7, end: 21, state: "unchanged", translation: "https://x.test", error: null },
        ],
    };

    const result = readResult(value, plan);

    assert.ok(result);
    assert.equal(fullTranslation(plan.chars, result), " 🙂안녕 \n\nhttps://x.test \n");
});

// 서버가 거부할 입력을 자르거나 전송하지 않는다.
test("scalar, segment and independent batch limits", () => {
    assert.equal(planText("🙂".repeat(5000)).error, null);
    assert.equal(planText("🙂".repeat(5001)).error, "TEXT_LIMIT");
    assert.equal(planText(" \t\r\n").spans.length, 0);
    assert.equal(planText("\uD800").error, "INVALID_REQUEST");

    for (const count of [64, 65, 128, 129]) {
        const plan = planText("x\n".repeat(count));
        assert.equal(plan.batches, Math.ceil(count / 16));
        assert.equal(plan.error, count > 128 ? "SEGMENT_LIMIT" : null);
    }
    const nine = planText(("a".repeat(990) + "\n").repeat(3) + "x\n".repeat(125));
    assert.equal(nine.spans.length, 128);
    assert.equal(nine.batches, 9);
    assert.equal(nine.error, "SEGMENT_LIMIT");
});

// URL은 하나의 구간에 들어가야 하고 링크 미리보기를 요청하지 않는다.
test("a URL crossing a split is never truncated", () => {
    const plan = planText("🙂".repeat(990) + "https://example.test/안녕");
    assert.equal(plan.spans[0].end, 990);
    assert.equal(plan.spans[1].start, 990);
    assert.equal(planText("https://" + "x".repeat(993)).error, "SEGMENT_LIMIT");
});

// 부분 실패의 단일 요청 ID가 원래 응답의 다른 구간을 덮지 않는지 확인한다.
test("partial recovery rebinds IDs and restricts full copy", () => {
    const plan = planText("hi\nhi");
    const first = { id: "p001", start: 0, end: 2, state: "translated", translation: "가", error: null };
    const missing = { id: "p002", start: 3, end: 5, state: "failed", translation: null, error: "TEMPORARILY_UNAVAILABLE" };
    const sample = { status: "partial", detectedLanguage: "en", warnings: [], segments: [first, missing] };
    const previous = readResult(sample, plan);
    const retry = readResult({
        ...sample, status: "complete", segments: [{ ...first, translation: "나" }],
        warnings: [{ code: "LOW_CONFIDENCE", segmentId: "p001" }],
    }, planText("hi"));

    const recovered = mergeSegment(previous, 1, retry);

    assert.equal(fullTranslation(plan.chars, previous), null);
    assert.equal(fullTranslation(plan.chars, recovered), "가\n나");
    assert.equal(recovered.segments[1].start, 3);
    assert.equal(recovered.warnings[0].segmentId, "p002");
    assert.equal(mergeSegment(previous, 0, retry), previous);
    for (const change of [{ id: "p001" }, { start: 4 }, { error: "OTHER" }]) {
        assert.equal(readResult({ ...sample, segments: [first, { ...missing, ...change }] }, plan), null);
    }
    assert.equal(readResult({ ...sample, status: "complete" }, plan), null);
    assert.equal(readResult({ ...sample, segments: [first] }, plan), null);
});

// 미결을 재시도 가능한 장애로 해석하지 않는다.
test("retry policy checks both HTTP status and error body", () => {
    for (const status of [409, 502, 504, 500]) {
        assert.equal(readProblem(status, "TEMPORARILY_UNAVAILABLE", "10").blocked, true);
    }
    assert.equal(readProblem(503, undefined, null).blocked, true);
    assert.equal(readProblem(503, "TEMPORARILY_UNAVAILABLE", null).blocked, false);

    for (const code of ["BUSY", "RATE_LIMIT", "DAILY_LIMIT", "SERVICE_BUDGET_EXCEEDED"]) {
        assert.deepEqual(readProblem(429, code, "20"), { code, blocked: false, seconds: 20 });
        for (const locale of ["ko", "ja", "en", "learning"]) assert.ok(contentCopy(locale)[code]);
    }
});
