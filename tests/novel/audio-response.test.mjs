import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { playbackErrorLabel, readerLabels } from "../../src/features/novel/readerLabels.ts";
import { novelVoice } from "../../src/features/novel/translationLanguage.ts";

const filename = new URL("../../src/services/novel/novelReaderService.ts", import.meta.url);
const compiled = ts.transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

// 실제 응답 검증기는 그대로 실행하고 HTTP 호출만 응답 fixture로 교체한다.
function client(response, status = 200) {
    const exports = {};
    const calls = [];
    runInNewContext(compiled, {
        exports, performance, AbortController, setTimeout, clearTimeout, atob, Blob,
        require(name) {
            if (name === "@/features/novel/readerModel") return {};
            assert.equal(name, "@/lib/apiClient");
            return { apiClient: async (path, options) => {
                calls.push({ path, ...JSON.parse(options.body) });
                return Response.json({ body: response }, { status });
            } };
        },
    }, { filename: filename.pathname });
    return { service: exports.novelReaderService, calls };
}

const published = {
    revision: "rev", segmentId: "line1", language: "ja", partIndex: 0, partCount: 1,
    provider: "qwen", cacheDisposition: "HIT", contentType: "audio/ogg",
    audioPolicyVersion: "qwen-prepared-01-v1|qwen3-tts-0.6b-base-int4", audioBase64: "T2dnUw==",
};
const load = (service, language = "ja") => service.audio(
    "/episode", "rev", "line1", language, 0, new AbortController().signal,
);

test("피쉬 1 설정은 일본어 Qwen 1번을 사용하며 서비스 중단을 자동 재합성하지 않는다", async () => {
    const voice = novelVoice("fish-audio-01");
    const play = service => service.audio("/episode", "rev", "line1", "ja", 0,
        new AbortController().signal, undefined, "ko", voice);

    // 원문만 요청한 경우 저장된 파일과 새로 준비한 파일을 모두 재생할 수 있다.
    for (const cacheDisposition of ["HIT", "GENERATED"]) {
        const { service, calls } = client({ ...published, cacheDisposition });
        const part = await play(service);
        assert.equal(part.cacheHit, cacheDisposition === "HIT");
        assert.equal(calls.length, 1);
        assert.equal(calls[0].voice, "qwen-prepared-01");
        assert.equal(calls[0].language, "ja");
    }

    // 서비스 오류는 재생 권한 안내나 다른 보이스로 대체하지 않는다.
    for (const code of ["NOVEL_SHARED_TTS_UNAVAILABLE", "GATEWAY_UNAVAILABLE"]) {
        const { service, calls } = client({ code }, 503);
        const labels = readerLabels("ko");
        await assert.rejects(play(service), error =>
            playbackErrorLabel(error.message, labels) === labels.audioServiceUnavailable);
        assert.equal(calls.length, 1);
    }
});

test("default Japanese playback accepts the published Qwen Opus without asking for a new voice", async () => {
    const { service, calls } = client(published);
    const result = await load(service);

    assert.equal(result.cacheHit, true);
    assert.equal(result.blob.type, "audio/ogg");
    assert.equal(calls.length, 1);
    assert.equal(calls[0].voice, undefined);
});

test("default voice does not accept unpublished or mismatched Qwen responses", async () => {
    for (const changes of [{ cacheDisposition: "MISS" }, { audioPolicyVersion: "other" },
        { contentType: "audio/wav" }, { revision: "stale" }]) {
        await assert.rejects(load(client({ ...published, ...changes }).service), /INVALID_AUDIO_CONTRACT/);
    }
    await assert.rejects(load(client({ ...published, language: "ko" }).service, "ko"), /INVALID_AUDIO_CONTRACT/);
});
