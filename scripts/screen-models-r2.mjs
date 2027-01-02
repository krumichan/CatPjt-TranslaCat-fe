import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { open } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

import catalog from "../public/workers/screen/v1/models.json" with { type: "json" };
import digests from "../src/features/screen-translation/digests.json" with { type: "json" };
import { checkResponse, verifyBlock } from "../public/workers/screen/v1/download.mjs";

const blockSize = 32 * 1024 * 1024;

/** 공개 URL의 경로가 업로드 키와 일치하도록 호스트 및 접두부를 분리한다. */
export function destination(base, model) {
    const url = new URL(base);
    if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash ||
        !/^\/[A-Za-z0-9/_.-]*$/.test(url.pathname)) throw Error("Invalid public model URL");
    if (!/^[a-f0-9]{64}$/.test(model.sha256) || !/^[\w.-]+\.gguf$/.test(model.file)) {
        throw Error("Invalid model key");
    }

    const prefix = url.pathname.replace(/\/+$/, "");
    const key = `${prefix}/${model.sha256}/${model.file}`.slice(1);
    return { key, url: url.origin + "/" + key };
}

/** 모든 선택 파일의 크기, 전체 SHA-256, 브라우저용 분할 해시를 업로드 전에 대조한다. */
export async function inspectFile(path, model, blocks, step = blockSize) {
    const file = await open(path, "r");
    try {
        const { size } = await file.stat();
        if (size !== model.bytes || size > 5 * 1024 ** 3 || blocks.length !== Math.ceil(size / step)) {
            throw Error("Invalid model size or block count");
        }

        // 전체 파일을 메모리에 두지 않고 한 번 순회한다. Content-MD5는 PUT 본문 전송 확인용이다.
        const sha = createHash("sha256");
        const md5 = createHash("md5");
        const buffer = Buffer.allocUnsafe(Math.min(size, step));
        for (let start = 0; start < size; start += step) {
            const part = buffer.subarray(0, Math.min(step, size - start));
            let offset = 0;
            while (offset < part.length) {
                const { bytesRead } = await file.read(part, offset, part.length - offset, start + offset);
                if (!bytesRead) throw Error("Unexpected EOF");
                offset += bytesRead;
            }
            await verifyBlock(part, blocks[start / step]);
            sha.update(part);
            md5.update(part);
        }

        if (sha.digest("hex") !== model.sha256) throw Error("SHA-256 mismatch");
        return md5.digest("base64");
    } finally {
        await file.close();
    }
}

// 운영자의 AWS CLI 설정으로만 인증한다. 셸 문자열이나 FE 빌드 변수에 비밀 키를 넣지 않는다.
function aws(args) {
    const stdout = execFileSync("aws", ["s3api", ...args, "--region", "auto", "--output", "json", "--no-cli-pager"], {
        windowsHide: true, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
        env: { ...process.env, AWS_REQUEST_CHECKSUM_CALCULATION: "when_required" },
    });
    return JSON.parse(stdout);
}

/** 같은 해시 키에는 덮어쓰지 않는다. 기존 객체는 길이와 메타데이터가 맞을 때만 재사용한다. */
export function publish(item, account, bucket, run = aws) {
    if (!/^[a-f0-9]{32}$/.test(account ?? "") || !/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket ?? "")) {
        throw Error("Invalid R2 account or model bucket");
    }
    const { model, path, checksum, key } = item;
    const target = [
        "--endpoint-url", `https://${account}.r2.cloudflarestorage.com`,
        "--bucket", bucket, "--key", key,
    ];

    // 404 이외의 오류는 신규 객체로 간주하지 않는다.
    const head = () => run(["head-object", ...target]);
    let current;
    try {
        current = head();
    } catch (error) {
        if (!/\(404\)|\(NoSuchKey\)|\(NotFound\)/.test(String(error.stderr))) throw error;
        run([
            "put-object", ...target, "--body", path, "--if-none-match", "*",
            "--content-type", "application/octet-stream", "--content-md5", checksum,
            "--cache-control", "public, max-age=31536000, immutable, no-transform",
            "--metadata", "sha256=" + model.sha256,
        ]);
        current = head();
    }

    if (current.ContentLength !== model.bytes || current.Metadata?.sha256 !== model.sha256 ||
        current.ETag?.replaceAll('"', "") !== Buffer.from(checksum, "base64").toString("hex")) {
        throw Error("R2 object mismatch. Existing object kept.");
    }
}

// 브라우저가 해당 오리진에서 전체 크기와 구간 헤더를 읽을 수 있는지 검사한다.
function checkCors(response, origin) {
    const allow = response.headers.get("access-control-allow-origin");
    if (allow !== origin && allow !== "*") throw Error("Origin not allowed");
    const exposed = (response.headers.get("access-control-expose-headers") ?? "").toLowerCase().split(/\s*,\s*/);
    if (response.status === 206 && !exposed.includes("content-range") && !exposed.includes("*")) {
        throw Error("Content-Range not exposed");
    }
}

// 잘못된 배포 설정은 첫 쓰기 전에 거부한다.
function validateOrigin(origin) {
    if (new URL(origin).origin !== origin || !origin.startsWith("https://")) throw Error("Invalid app origin");
}

/** 공개 도메인에서 HEAD와 실제 마지막 블록의 206·CORS·해시를 확인한다. */
export async function probe(item, origin, request = fetch) {
    const { url, model, blocks } = item;
    validateOrigin(origin);
    const options = { redirect: "error", credentials: "omit", signal: AbortSignal.timeout(120000) };
    const head = await request(url, { ...options, method: "HEAD", headers: { Origin: origin } });
    checkCors(head, origin);
    if (head.status !== 200 || Number(head.headers.get("content-length")) !== model.bytes) {
        throw Error("HEAD failed");
    }

    // 전체 파일로 대체되는 응답은 본문을 읽기 전에 중단한다.
    const start = (blocks.length - 1) * blockSize;
    const part = await request(url, { ...options, headers: { Origin: origin, Range: `bytes=${start}-` } });
    try {
        checkCors(part, origin);
        checkResponse(part, start, model.bytes);
        if (part.status !== 206 || Number(part.headers.get("content-length")) !== model.bytes - start) {
            throw Error("Invalid range length");
        }
        await verifyBlock(await part.arrayBuffer(), blocks.at(-1));
    } finally {
        if (!part.bodyUsed) await part.body?.cancel();
    }
}

// 기본 동작은 로컬 파일 검사다. 공개 도메인 검사와 쓰기는 각각 명시적으로 선택한다.
async function main() {
    const { values } = parseArgs({ options: {
        model: { type: "string" }, dir: { type: "string" }, apply: { type: "boolean" }, probe: { type: "boolean" },
    } });
    const selected = catalog.filter(item => values.model === "all" || item.id === values.model);
    if (!selected.length || (values.apply && values.probe) || (!values.probe && !values.dir)) {
        throw Error("--model basic|game|quality|all [--dir PATH [--apply] | --probe]");
    }

    // 일괄 배포에서도 원본 하나가 잘못되면 첫 쓰기 전에 중단한다.
    const env = process.env;
    if (values.apply || values.probe) validateOrigin(env.SCREEN_APP_ORIGIN);
    const plan = [];
    for (const model of selected) {
        const blocks = digests[model.id];
        const item = { model, blocks, ...destination(env.NEXT_PUBLIC_SCREEN_MODEL_BASE_URL, model) };
        if (!values.probe) {
            item.path = resolve(values.dir, model.file);
            item.checksum = await inspectFile(item.path, model, blocks);
        }
        plan.push(item);
        console.log("PLAN", model.id, model.bytes, item.url);
    }

    for (const item of plan) {
        if (values.apply) publish(item, env.SCREEN_R2_ACCOUNT_ID, env.SCREEN_R2_BUCKET);
        if (values.apply || values.probe) {
            await probe(item, env.SCREEN_APP_ORIGIN);
            console.log("VERIFIED", item.model.id);
        }
    }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    main().catch(error => {
        // AWS CLI 원문에는 운영 경로가 포함될 수 있어 요약만 출력한다.
        console.error(error.stderr ? "AWS CLI failed: " + (String(error.stderr).match(/\([\w.-]+\)/)?.[0] ?? error.status) : error.message);
        process.exitCode = 1;
    });
}
