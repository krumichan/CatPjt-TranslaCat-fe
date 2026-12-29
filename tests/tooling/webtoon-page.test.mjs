import assert from "node:assert/strict";
import test from "node:test";

import { verticalBlocks, possibleSymbols, joinKoreanColumns } from "@/features/image-composition/verticalBlocks";

import { artRegions } from "@/features/image-translation/artwork";
import { prepareInputSelection } from "@/features/image-translation/model";
import { quotedWebtoonRegions, renderWebtoonPage, webtoonRegions } from "@/features/image-translation/webtoonPage";

// 장수 경계는 개별 파일의 글자 수나 이미지에 포함된 표현 개수와 독립적이다.
test("webtoon accepts 100 pages and rejects the 101st", () => {
    const files = Array.from({ length: 101 }, (_, index) => ({ name: index + ".png", size: 80 }));

    const accepted = prepareInputSelection("FILES", files.slice(0, 100), "");
    assert.equal(accepted.files.size, 100);
    assert.equal(prepareInputSelection("FILES", files, ""), "fileCount");
});

// 서버 원본을 변경하지 않고 명시적으로 고친 항목만 다시 식자한다.
test("webtoon keeps long translations and all regions when editing", () => {
    const sentence = "아주 긴 번역문입니다. ".repeat(400);
    const segments = Array.from({ length: 15 }, (_, i) => ({
        segmentId: String(i), translatedText: sentence, needsReview: true,
    }));

    const result = webtoonRegions(segments, new Map([["13", "  수정  "], ["14", " "]]));

    assert.equal(result.length, 15);
    assert.equal(result[0].translatedText, sentence);
    assert.equal(result[0].needsReview, true);
    assert.equal(result[13].translatedText, "수정");
    assert.equal(result[13].needsReview, false);
    assert.equal(result[14].translatedText, null);
    assert.equal(segments[13].translatedText, sentence);
});

// 앞선 페이지가 취소되더라도 다음 페이지에서 치수 검사를 건너뛰지 않는다.
test("webtoon cancels before decoding and checks the next page independently", async () => {
    let decodes = 0;
    const image = { naturalWidth: 120, naturalHeight: 80, decode: async () => { decodes++; } };

    const cancelled = renderWebtoonPage(image, 120, 80, "ko", [], AbortSignal.abort());
    const mismatched = renderWebtoonPage(image, 100, 80, "ko", [], new AbortController().signal);

    await assert.rejects(cancelled, { name: "AbortError" });
    await assert.rejects(mismatched, /IMAGE_DIMENSION_MISMATCH/);
    assert.equal(decodes, 1);
});

// 정상적인 짧은 열과 긴 이웃 열의 좌표를 만화와 다른 크기로 만든다.
function verticalSegment(id, x, top = 20, bottom = 170) {
    return {
        segmentId: String(id), readingOrder: id, sourceText: "文字", translatedText: "번역문",
        needsReview: false, writingMode: "vertical-rtl",
        polygon: [[x, top], [x + 40, top], [x + 40, bottom], [x, bottom]],
    };
}

// 미세하게 겹친 세로 열과 마지막 짧은 열을 입력 순서에 상관없이 한 번씩 배치한다.
test("webtoon groups neighbouring vertical columns in reading order", () => {
    const regions = [verticalSegment(2, 30, 85, 160), verticalSegment(1, 66), verticalSegment(0, 101)];

    const groups = verticalBlocks(regions, 200, 200);

    assert.deepEqual(groups.map(g => g.columns.map(c => c.segment.segmentId)), [["0", "1", "2"]]);
    assert.deepEqual(regions.map(r => r.segmentId), ["2", "1", "0"]);
});

// 검토가 필요한 열과 먼 열은 같은 영역으로 지우지 않는다.
test("webtoon protects reviewed, separate and invalid columns", () => {
    const a = verticalSegment(0, 140);
    const b = verticalSegment(1, 105);
    const c = verticalSegment(2, 20);

    assert.equal(verticalBlocks([a, c], 200, 200).length, 0);
    assert.equal(verticalBlocks([a, { ...b, needsReview: true }], 200, 200).length, 0);
    assert.equal(verticalBlocks([a, { ...b, translatedText: null }], 200, 200).length, 0);
    assert.equal(verticalBlocks([a, b], 170, 200).length, 0);
    assert.equal(verticalBlocks([a, b, { ...b, needsReview: true }], 200, 200).length, 0);
});

// 작은 단일 대사와 사용자가 수정한 기호는 검토용 묶음으로 보내지 않는다.
test("webtoon keeps a short reply and explicit corrections", () => {
    const regions = [130, 96, 62, 330, 296, 262].map((x, i) => verticalSegment(i, x));
    const groups = verticalBlocks(regions, 400, 220);
    const reply = { ...verticalSegment(6, 10), sourceText: "あ", translatedText: "아",
        writingMode: "horizontal-ltr", polygon: [[1,1],[14,1],[14,12],[1,12]] };
    const second = { ...reply, segmentId: "7", polygon: [[2,13],[15,13],[15,24],[2,24]] };

    const ctx = { canvas: { width: 400, height: 220 },
        getImageData: (_x, _y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4).fill(255) }) };
    assert.equal(groups.length, 2);
    assert.equal(possibleSymbols([reply], groups, ctx).size, 0);
    assert.equal(possibleSymbols([reply, second], groups, ctx).size, 0);
    const corrected = webtoonRegions([reply, second], new Map([["6", "아"]]));
    assert.equal(possibleSymbols(corrected, groups, ctx).size, 0);
});

// 자동 번역의 경계 오류만 정리하고 직접 고친 문장과 정상 인용은 그대로 보존한다.
test("join Korean column punctuation without changing edits or numbers", () => {
    const fragments = ["“기준은", ",“새 기사가", "있는가”"];
    assert.equal(joinKoreanColumns(fragments, false), "기준은, “새 기사가 있는가”");
    assert.equal(joinKoreanColumns(["“쟁점은", ",“갈 수", "있느냐입니다”"], false),
        "쟁점은, “갈 수 있느냐”입니다");
    assert.equal(joinKoreanColumns(["“갈 수", "있는가”"], false), "“갈 수 있는가”");
    assert.equal(joinKoreanColumns(fragments, true), fragments.join(" "));
    assert.equal(joinKoreanColumns(["“예, “정답”", "맞습니다”"], false), "“예, “정답” 맞습니다”");
    assert.equal(joinKoreanColumns(["그것은 자", "만입니다", "."], false), "그것은 자만입니다.");
    assert.equal(joinKoreanColumns(["1", ",234원", "입니다."], false), "1,234원입니다.");
    assert.equal(joinKoreanColumns(["  한 줄\n", " 다음 "], true), "  한 줄\n  다음 ");
});

// 원문·번역·그림의 근거가 모두 일치할 때만 해당 열의 닫는 부호 하나를 보충한다.
test("restore one verified corner before a Korean possessive in the same vertical group", () => {
    const group = [
        { ...verticalSegment(0, 101), sourceText: "「選手の条件は", translatedText: "「선수의 조건은," },
        { ...verticalSegment(1, 66), sourceText: "、「記録が", translatedText: "“기록이" },
        { ...verticalSegment(2, 30), sourceText: "あるか」です", translatedText: "있는가”입니다" },
    ];
    const restore = (items, confirm = () => true) => quotedWebtoonRegions(items, 200, 200, confirm);

    const next = restore(group, (column, pos, count) => column.segment === group[0] && pos === 2.5 && count === 7);
    assert.equal(next[0].translatedText, "「선수」의 조건은,");
    assert.equal(next[1], group[1]);
    assert.equal(next[2], group[2]);
    assert.equal(restore(next), next);
    assert.equal(group[0].translatedText, "「선수의 조건은,");
    assert.equal(restore(group, () => false), group);

    // 원문에 이미 닫는 부호가 있는 경우와 ASCII 인용도 같은 의미로 처리한다.
    const complete = [
        { ...group[0], sourceText: "「選手」の条件は" },
        { ...group[1], translatedText: '"기록이' },
        { ...group[2], translatedText: '있는가"입니다' },
    ];
    assert.equal(restore(complete, () => assert.fail())[0].translatedText, "「선수」의 조건은,");

    // 소유격이 모호하거나 다른 열까지 인용이 이어지는 경우, 수동 수정, 다른 말풍선은 보존한다.
    for (const [index, change] of [
        [0, { translatedText: "「선수의 기록의 조건은," }], [0, { translatedText: "선수의 조건은," }],
        [0, { sourceText: "「選手の技の条件は" }], [0, { sourceText: "「選手がいる" }],
        [0, { edited: true }], [1, { edited: true }], [2, { needsReview: true }],
        [1, { writingMode: "horizontal-ltr" }], [2, { sourceText: "あるか」です」" }],
        [2, { translatedText: "있는가”입니다」" }], [2, { translatedText: "있는가입니다" }],
        [2, { polygon: verticalSegment(2, 1).polygon }],
    ]) {
        const items = group.map((s, j) => index === j ? { ...s, ...change } : s);
        assert.equal(restore(items, () => assert.fail("unrelated quote")), items);
    }
});

// 부호 모양이 달라도 원문 경계와 그림 증거를 모두 요구한다.
test("match each outer and inner quote independently without normalizing the text", () => {
    const columns = (prefix, second, last) => [
        { ...verticalSegment(0, 101), sourceText: "「作家の条件は", translatedText: prefix },
        { ...verticalSegment(1, 66), sourceText: "、「作品が", translatedText: second },
        { ...verticalSegment(2, 30), sourceText: "あるか」です", translatedText: last },
    ];
    const restore = (items, confirm = () => true) => quotedWebtoonRegions(items, 200, 200, confirm);

    // 겉과 안의 표시는 각각 원래 양식을 유지한다. 검증이 실패하면 배열도 원본을 반환한다.
    for (const [left, right, inner, end] of [
        ["“", "”", "‘", "’"], ['"', '"', "'", "'"], ["‘", "’", "“", "”"],
        ["「", "」", '"', '"'], ["『", "』", "「", "」"], ["'", "'", '"', '"'],
    ]) {
        const items = columns(left + "작가의 조건은,", inner + "작품이", "있는가" + end + "입니다");
        assert.equal(restore(items, () => false), items);
        const fixed = restore(items);
        assert.equal(fixed[0].translatedText, left + "작가" + right + "의 조건은,");
        assert.equal(fixed[1], items[1]);
        assert.equal(fixed[2], items[2]);
        assert.equal(restore(fixed), fixed);
        for (const pos of [0, 1, 2]) {
            const edited = items.map((item, i) => i === pos ? { ...item, edited: true } : item);
            assert.equal(restore(edited), edited);
        }
    }

    // 다른 쌍으로 닫은 인용, 이미 닫힌 바깥 인용, 빈 인용과 모호한 아포스트로피는 보존한다.
    for (const items of [
        columns("“작가의 조건은,", "‘작품이", "있는가”입니다"),
        columns("“작가의 조건은,", "‘작품이", "있는가’입니다”"),
        columns("“작가”의 조건은,", "‘작품이", "있는가’입니다"),
        columns("“작가의 조건은,", "‘ ’", "입니다"),
        columns('"작가의 조건은,', "'작품이", '있는가"입니다'),
        columns("'작가의 조건은,", "‘it's", "a book’입니다"),
        columns("“작가의 조건은,", "’작품이", "있는가’입니다"),
    ]) {
        assert.equal(restore(items, () => assert.fail("ambiguous quote")), items);
    }
});

// 혼합 페이지에서 밝은 한 글자 대사와 원화 위의 효과음을 구별한다.
test("illustrated captions preserve their source without changing ordinary dialogue", () => {
    const prior = globalThis.document;
    const ctx = {
        clearRect() {},
        drawImage(image, x) { this.shade = x === 20 ? 250 : 36; },
        getImageData() { return { data: new Uint8Array(4096).fill(this.shade).map((v, i) => i % 4 === 3 ? 255 : v) }; },
    };
    globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
    try {
        const lines = ["え？", "ガッ", "STOP!", "잠깐", "0"].map((sourceText, index) => {
            const x = 20 + index * 80;
            return { sourceText, segmentId: String(index), translatedText: "글", needsReview: index === 3,
                polygon: [[x, 30], [x + 30, 30], [x + 30, 60], [x, 60]] };
        });

        const image = { naturalWidth: 1024, naturalHeight: 1536 };
        const result = artRegions(image, lines);

        assert.equal(result[0].preserveArtwork, false);
        assert.equal(result[1].preserveArtwork, true);
        assert.equal(result[2].preserveArtwork, true);
        assert.equal(result[3], lines[3]);
        assert.ok(result[4].needsReview);
        const edits = webtoonRegions(lines, new Map([["4", "영"]]));
        assert.equal(artRegions(image, edits)[4].needsReview, false);
        assert.equal(lines[4].needsReview, false);
    } finally {
        if (prior === undefined) delete globalThis.document;
        else globalThis.document = prior;
    }
});
