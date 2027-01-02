import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { models, modelUrl, storageName } from "@/features/screen-translation/storage";
import { resume } from "../../public/workers/screen/v1/download.mjs";
import { destination, inspectFile, probe, publish } from "../../scripts/screen-models-r2.mjs";

const source = Buffer.from("abcdefghij");
const step = 4;
const blocks = ["abcd", "efgh", "ij"].map(value => createHash("sha256").update(value).digest("base64"));
const spec = { bytes: source.length, hashes: blocks, blockSize: step, url: "https://models.example/test" };
const origin = "https://app.example";
const base = "https://models.example/screen/";
const account = "a".repeat(32);
const signal = new AbortController().signal;

// 실제 OPFS와 같은 위치 기반 읽기·쓰기 및 잘라내기를 작은 버퍼에 재현한다.
function disk(initial = "") {
    let data = Buffer.from(initial);
    return {
        getSize: () => data.length,
        value: () => data.toString(),
        read(part, { at }) {
            part.set(data.subarray(at, at + part.length));
            return part.length;
        },
        write(part, { at }) {
            assert.equal(at, data.length);
            data = Buffer.concat([data, part]);
            return part.length;
        },
        truncate(size) { data = data.subarray(0, size); },
        flush() {},
    };
}

// HTTP 스트림 경계를 블록 크기와 다르게 전달한다.
function response(parts, start = 0) {
    const input = new ReadableStream({
        start(controller) {
            for (const part of parts) controller.enqueue(Buffer.from(part));
            controller.close();
        },
    });
    const headers = start ? { "Content-Range": `bytes ${start}-9/10` } : {};
    return new Response(input, { status: start ? 206 : 200, headers });
}

// 배포 도구와 FE가 동일한 키를 사용하고 기존 파일을 그대로 읽어야 한다.
test("versioned model keys, URLs and legacy files agree", () => {
    // 준비
    assert.deepEqual(models.map(item => item.id), ["basic", "game", "quality"]);
    for (const model of models) {
        // 실행
        const item = destination(base, model);
        const updated = { ...model, sha256: "e".repeat(64) };

        // 검증
        assert.equal(modelUrl(model, base), item.url);
        assert.equal(item.key, "screen/" + model.sha256 + "/" + model.file);
        assert.equal(storageName(model), model.file);
        assert.notEqual(storageName(model), storageName(updated));
        assert.equal(modelUrl(model, ""),
            `https://huggingface.co/${model.repo}/resolve/${model.revision}/${model.file}?download=true`);
        assert.match(model.revision, /^[0-9a-f]{40}$/);
        for (const url of ["http://insecure", "https://user@example.com", base + "?token=x"]) {
            assert.throws(() => destination(url, model));
            assert.throws(() => modelUrl(model, url));
        }
    }
});

// 손상된 꼬리를 재사용하지 않고 네트워크에서 필요한 구간만 받는다.
test("resume verifies the prefix, discards damage and requests only missing bytes", async () => {
    for (const initial of ["abcdxx", "abcdzzzz", "abcdefghix", "x"]) {
        // 준비
        const handle = disk(initial);
        const start = initial === "x" ? 0 : initial.length === 10 ? 8 : 4;
        const reports = [];
        let options;

        // 실행
        await resume(handle, spec, 10 - initial.length, signal, value => reports.push(value), async (_, request) => {
            options = request;
            return response([source.subarray(start, start + 1), source.subarray(start + 1)], start);
        });

        // 검증
        assert.equal(handle.value(), source.toString());
        assert.equal(reports.at(-1).bytes, 10);
        assert.equal(options.headers.Range, start ? `bytes=${start}-` : undefined);
        assert.equal(options.credentials, "omit");
        assert.equal(options.referrerPolicy, "no-referrer");
    }
});

// 취소 시 디스크에 검증된 첫 블록만 남아야 한다.
test("pause keeps only verified data and a complete model needs no network", async () => {
    // 준비
    const task = new AbortController();
    const handle = disk();

    // 실행
    const job = resume(handle, spec, 10, task.signal, value => {
        if (value.bytes === 4) task.abort();
    }, async () => response(["abcd", "efghij"]));

    // 검증
    await assert.rejects(job, { name: "AbortError" });
    assert.equal(handle.value(), "abcd");
    await resume(disk(source), spec, 0, signal, () => {}, () => assert.fail("unexpected request"));
});

// 잘못된 응답과 용량 부족을 구분하고 기존 저장 구간을 보존한다.
test("invalid resume responses never append data", async () => {
    // 준비
    const handle = disk("abcd");
    const replies = [
        response(["abcdefghij"]), response(["efghij"], 3),
        new Response("efghij", { status: 206 }),
        new Response("", { status: 416 }),
        new Response("efghij", { status: 206, headers: { "Content-Range": "bytes 4-9/10", "Content-Length": "12" } }),
        new Response("efghij", { status: 206, headers: { "Content-Range": "bytes 4-9/10", "Content-Encoding": "gzip" } }),
    ];

    // 실행·검증
    for (const reply of replies) {
        await assert.rejects(resume(handle, spec, 6, signal, () => {}, async () => reply), /range|download|invalid/);
        assert.equal(handle.value(), "abcd");
    }
    await assert.rejects(resume(handle, spec, 5, signal, () => {}, () => assert.fail("unexpected request")), /storage/);
});

// 데이터가 잘리거나 더 붙은 응답의 마지막 구간을 완료로 저장하지 않는다.
test("bad blocks, short responses and trailing bytes do not complete a model", async () => {
    for (const parts of [["abcdefgZij"], ["abcd", "efg"], ["abcdefghij", "x"]]) {
        // 준비
        const handle = disk();

        // 실행·검증
        await assert.rejects(resume(handle, spec, 10, signal, () => {}, async () => response(parts)), /invalid/);
        assert.equal(handle.value(), parts.length === 2 && parts[1] === "x" ? "abcdefgh" : "abcd");
    }
});

// 실제 파일을 읽어 원본 검증 실패가 업로드 전 감지되는지 확인한다.
test("publisher checks whole-file and block hashes", async t => {
    // 준비
    const dir = await mkdtemp(join(tmpdir(), "screen-model-"));
    t.after(() => rm(dir, { recursive: true }));
    const path = join(dir, "small.gguf");
    await writeFile(path, source);
    const model = { bytes: 10, sha256: createHash("sha256").update(source).digest("hex") };

    // 실행
    const checksum = await inspectFile(path, model, blocks, step);

    // 검증
    assert.equal(checksum, createHash("md5").update(source).digest("base64"));
    await assert.rejects(inspectFile(path, { ...model, bytes: 9 }, blocks, step), /size/);
    await assert.rejects(inspectFile(path, { ...model, sha256: "x" }, blocks, step), /SHA-256/);
    await assert.rejects(inspectFile(path, model, [...blocks].reverse(), step), /invalid/);
});

// 운영 자격 증명 없이 AWS CLI 호출 인자와 재실행 동작을 검사한다.
test("R2 publishing uses conditional PUT and refuses existing mismatches", () => {
    // 준비
    const model = models[0];
    const checksum = createHash("md5").update(source).digest("base64");
    const item = { model, checksum, path: "source.gguf", ...destination(base, model) };
    const head = { ContentLength: model.bytes, Metadata: { sha256: model.sha256 },
        ETag: '"' + Buffer.from(checksum, "base64").toString("hex") + '"' };
    const calls = [];
    const run = args => {
        calls.push(args);
        if (calls.length === 1) throw Object.assign(Error("missing"), { stderr: "(404)" });
        return head;
    };

    // 실행
    publish(item, account, "model-bucket", run);
    publish(item, account, "model-bucket", run);

    // 검증
    assert.deepEqual(calls.map(args => args[0]), ["head-object", "put-object", "head-object", "head-object"]);
    assert.equal(calls[1][calls[1].indexOf("--if-none-match") + 1], "*");
    assert.equal(calls[1][calls[1].indexOf("--content-md5") + 1], checksum);
    assert.throws(() => publish(item, account, "model-bucket", () => ({})), /mismatch/);
    assert.throws(() => publish(item, account, "model-bucket", () => { throw Error("403"); }), /403/);
});

// 범위 응답을 받아도 브라우저에서 Content-Range를 볼 수 없으면 배포 확인에 실패한다.
test("the public probe checks CORS and hashes the final range", async () => {
    // 준비
    const item = { model: { bytes: 33554434 }, blocks: ["unused", blocks[2]], url: spec.url };
    let exposed = "Content-Range";
    const request = async (_, options) => {
        const headers = { "Access-Control-Allow-Origin": origin };
        if (options.method === "HEAD") return new Response(null, { headers: { ...headers, "Content-Length": "33554434" } });
        assert.equal(options.headers.Range, "bytes=33554432-");
        return new Response("ij", { status: 206, headers: {
            ...headers, "Content-Range": "bytes 33554432-33554433/33554434",
            "Content-Length": "2", "Access-Control-Expose-Headers": exposed,
        } });
    };

    // 실행·검증
    await probe(item, origin, request);
    exposed = "ETag";
    await assert.rejects(probe(item, origin, request), /not exposed/);
});
