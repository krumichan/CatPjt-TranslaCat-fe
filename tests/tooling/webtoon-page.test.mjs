import assert from "node:assert/strict";
import test from "node:test";

import { prepareInputSelection } from "@/features/image-translation/model";
import { renderWebtoonPage, webtoonRegions } from "@/features/image-translation/webtoonPage";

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
