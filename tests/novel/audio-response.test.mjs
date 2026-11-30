import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const filename = new URL("../../src/services/novel/novelReaderService.ts", import.meta.url);
const compiled = ts.transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

// 실제 응답 검증기는 그대로 실행하고 HTTP 호출만 응답 fixture로 교체한다.
function client(response) {
    const exports = {};
    const calls = [];
    runInNewContext(compiled, {
        exports, performance, AbortController, setTimeout, clearTimeout, atob, Blob,
        require(name) {
            if (name === "@/features/novel/readerModel") return {};
            assert.equal(name, "@/lib/apiClient");
            return { apiClient: async (path, options) => {
                calls.push({ path, ...JSON.parse(options.body) });
                return Response.json({ body: response });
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
