import assert from "node:assert/strict";
import test from "node:test";

import { documentActions } from "../../src/features/document-translation/model.ts";
import { imageJobLinks, imageUploadActions, retryableImagePages } from "../../src/features/image-translation/model.ts";

const expiresAt = "2026-12-21T14:00:00.000Z";
const beforeExpiry = Date.parse(expiresAt) - 1;
const result = { status: "SUCCEEDED", expiresAt, downloadPath: "/jobs/example/download", retryable: false };

test("취소한 문서와 재시도할 수 없는 실패에는 원본 재선택만 허용한다", () => {
    // 준비
    const failure = { ...result, status: "FAILED", retryable: true, downloadPath: null };

    // 실행
    const cancelled = documentActions({ ...failure, status: "CANCELLED" }, beforeExpiry, "idle");
    const stopped = documentActions({ ...failure, retryable: false }, beforeExpiry, "idle");
    const retry = documentActions(failure, beforeExpiry, "idle");

    // 검증
    assert.equal(cancelled.canRetry, false);
    assert.equal(cancelled.canDownload, false);
    assert.equal(stopped.canRetry, false);
    assert.equal(retry.canRetry, true);
    assert.equal(documentActions(failure, Date.parse(expiresAt), "idle").canRetry, false);
});

test("응답 유실 뒤에는 상태 응답에 다운로드 경로가 남은 경우에만 재수령한다", () => {
    // 준비
    const used = { ...result, downloadPath: null };

    // 실행
    const pending = documentActions(result, beforeExpiry, "checking");
    const available = documentActions(result, beforeExpiry, "idle");
    const handoff = documentActions(result, beforeExpiry, "downloaded");
    const reopened = documentActions(used, beforeExpiry, "idle");

    // 검증
    assert.equal(pending.canDownload, false);
    assert.equal(available.canDownload, true);
    assert.equal(handoff.canDownload, false);
    assert.equal(reopened.canDownload, false);
    assert.equal(reopened.consumed, true);
    assert.equal(documentActions(result, Date.parse(expiresAt), "idle").canDownload, false);
});

test("미완료 웹툰 작업은 주소를 바로 지우지 않고 취소를 확인한다", () => {
    // 준비
    const waiting = { status: "AWAITING_UPLOAD", uploadComplete: false };

    // 실행
    const incomplete = imageUploadActions({ ...waiting, uploads: [{}] });
    const originalTab = imageUploadActions({ ...waiting, uploads: [{}] }, true);
    const expired = imageUploadActions(waiting);
    const full = imageUploadActions({ ...waiting, uploadComplete: true });
    const legacy = imageUploadActions({ status: "AWAITING_UPLOAD" });

    // 검증
    assert.equal(incomplete.incomplete, true);
    assert.equal(incomplete.canReset, false);
    assert.equal(incomplete.canContinue, false);
    assert.equal(incomplete.canPrepare, false);
    assert.equal(originalTab.canContinue, true);
    assert.equal(imageUploadActions(waiting, true).canContinue, false);
    assert.equal(expired.expired, true);
    assert.equal(expired.canPrepare, false);
    assert.equal(full.canPrepare, true);
    assert.equal(full.incomplete, false);
    assert.equal(legacy.incomplete, false);
    assert.equal(imageUploadActions({ status: "PREPARING" }).canReset, false);
    assert.equal(imageUploadActions({ status: "CANCELLED" }).canReset, true);
});

test("웹툰 작업 한도 안내에는 형식을 확인한 복귀 ID만 최대 다섯 개 노출한다", () => {
    // 준비
    const ids = Array.from({ length: 6 }, (_, n) => `b47eaa45-0000-4000-8000-00000000000${n}`);

    // 실행
    const links = imageJobLinks(["javascript:bad", 1, null, ids[0].toUpperCase(), ...ids]);

    // 검증
    assert.deepEqual(links, ids.slice(0, 5));
    assert.deepEqual(imageJobLinks(undefined), []);
});

test("웹툰 부분 실패 시 번역이 끝난 쪽과 재시도 금지된 쪽은 읽기만 가능하다", () => {
    // 준비
    const pages = [
        { pageId: "p1", state: "READY" },
        { pageId: "p2", state: "FAILED", failure: { retryable: true } },
        { pageId: "p3", state: "FAILED", failure: { retryable: false } },
        { pageId: "p4", state: "NO_TEXT" },
    ];

    // 실행
    const selected = retryableImagePages({ status: "PARTIAL_FAILED", pages });
    const processing = retryableImagePages({ status: "RUNNING", pages });

    // 검증
    assert.deepEqual(selected.map(page => page.pageId), ["p2"]);
    assert.deepEqual(processing, []);
});
