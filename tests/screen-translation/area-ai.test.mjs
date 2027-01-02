import assert from "node:assert/strict";
import { test } from "node:test";

import { nextBatch, matchedAnswers } from "@/features/screen-translation/areaAi";
import { phraseKey } from "@/features/screen-translation/engine";

// 영역 이외의 문구와 읽기 정보가 섞인 입력에서 전송할 수 있는 속성만 고른다.
test("screen AI sends only selected plain text and uses separate language batches", () => {
    // 준비
    const jp = { language: "ja", text: "明日の朝", zone: "focus", ruby: [["secret", "reading"]] };
    const kr = { language: "ko", text: "돌아가자", zone: "focus", ruby: [] };
    const outside = { ...jp, text: "private", zone: "chat" };
    const lines = [outside, jp, kr, jp];
    const cache = new Map();

    // 실행
    const first = nextBatch(lines, "opposite", cache, 12);
    cache.set(phraseKey(jp), {});
    const second = nextBatch(lines, "opposite", cache, 8);

    // 검증
    assert.deepEqual(first.request, {
        requestId: first.request.requestId, sourceLanguage: "ja", targetLanguage: "ko",
        segments: [{ id: "1", text: "明日の朝" }],
    });
    assert.equal(second.request.sourceLanguage, "ko");
    assert.equal(second.request.targetLanguage, "ja");
    assert.deepEqual(second.request.segments, [{ id: "1", text: "돌아가자" }]);
    assert.notEqual(first.request.requestId, second.request.requestId);
    assert.equal(nextBatch(lines, "ko", cache, 8), null);
    assert.equal(nextBatch([outside], "opposite", new Map(), 50), null);
    assert.equal(nextBatch([], "opposite", new Map(), 50), null);
});

// HTTP 계약의 문자 단위와 표현 수 제한을 초과하거나 조용히 잘라내지 않는다.
test("screen AI measures code points and defers whole phrases past the limit", () => {
    // 준비
    const line = { zone: "focus", language: "ko", text: "🍵".repeat(501) };
    const many = Array.from({ length: 14 }, (_, n) => ({ ...line, text: "번호" + n }));

    // 실행
    const batch = nextBatch([line], "ja", new Map(), 501);

    // 검증
    assert.equal(batch.characters, 501);
    assert.deepEqual(batch.request.segments.map(segment => Array.from(segment.text).length), [500, 1]);
    assert.equal(nextBatch(many, "ja", new Map(), 99).request.segments.length, 12);
    assert.equal(nextBatch(many, "ja", new Map(), 5).entries.length, 1);
    assert.throws(() => nextBatch([line], "ja", new Map(), 500), /aiLimit/);
    assert.throws(() => nextBatch([{ ...line, text: "가".repeat(4001) }], "ja", new Map(), 9000), /aiLong/);
});

// 늦거나 섞인 응답은 표시하지 않고 정상 표현만 복원한다.
test("screen AI rejects mismatched IDs and malformed or incomplete answers", () => {
    // 준비
    const phrase = { zone: "focus", language: "ja", text: "続".repeat(501) };
    const batch = nextBatch([phrase], "ko", new Map(), 1000);
    const a = { id: "1", status: "TRANSLATED", translatedText: "오늘" };
    const b = { id: "2", status: "TRANSLATED", translatedText: "아침" };
    const requestId = batch.request.requestId;

    // 실행
    const normal = matchedAnswers(batch, { requestId, segments: [b, a] });

    // 검증
    assert.equal(normal.get(phraseKey(phrase)), "오늘 아침");
    for (const segments of [[a], [a, b, a], [a, { ...b, status: "FAILED" }]]) {
        assert.equal(matchedAnswers(batch, { requestId, segments }).size, 0);
    }
    assert.throws(() => matchedAnswers(batch, { requestId: "other", segments: [a, b] }), /aiError/);
});
