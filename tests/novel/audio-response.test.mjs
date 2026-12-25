import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import * as playback from "../../src/features/novel/playback.ts";
import * as recovery from "../../src/features/novel/recovery.ts";
import * as translation from "../../src/features/novel/translationLanguage.ts";
import { playbackErrorLabel, readerLabels } from "../../src/features/novel/readerLabels.ts";
import { novelVoice } from "../../src/features/novel/translationLanguage.ts";

const filename = new URL("../../src/services/novel/novelReaderService.ts", import.meta.url);
const compiled = ts.transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

// 실제 응답 검증기는 그대로 실행하고 HTTP 호출만 응답 fixture로 교체한다.
function client(response, status = 200, overrides = {}) {
    const exports = {};
    const calls = [];
    runInNewContext(compiled, {
        exports, performance, AbortController, setTimeout, clearTimeout, atob, Blob, ...overrides,
        require(name) {
            if (name === "@/features/novel/readerModel") return {};
            assert.equal(name, "@/lib/apiClient");
            return { apiClient: async (path, options) => {
                calls.push({ path, ...JSON.parse(options.body) });
                if (typeof response === "function") return response(options, calls.length);
                return Response.json({ body: response }, { status });
            } };
        },
    }, { filename: filename.pathname });
    return { service: exports.novelReaderService, calls };
}

test("Qwen 원문 첫 요청과 명시 재시도에 서버가 허용하는 시도 번호를 전송한다", async () => {
    // 준비. 응답이 끝난 요청을 재합성하지 않고 전송 본문만 검사한다.
    for (const [voice, language, attempt, expected] of [
        ["qwen-prepared-01", "ja", 0, 0], ["qwen-prepared-01", "ja", 1, 1],
        ["qwen-prepared-02", "ja", 31, 31], ["marin", "ko", 1, undefined],
    ]) {
        const { service, calls } = client({ code: "NOVEL_SHARED_TTS_JOB_TERMINAL" }, 503);

        // 실행. 확정된 오류를 일반 503으로 바꾸지 않고 원래 코드로 전달한다.
        await assert.rejects(service.audio("/episode", "rev", "line1", language, 0,
            new AbortController().signal, undefined, "ko", voice, undefined, undefined, attempt),
        { message: "NOVEL_SHARED_TTS_JOB_TERMINAL" });

        // 검증. 재시도는 상위 UI에서 요청할 때만 발생한다.
        assert.equal(calls.length, 1);
        assert.equal(calls[0].retryAttempt, expected);
    }
});

const published = {
    revision: "rev", segmentId: "line1", language: "ja", partIndex: 0, partCount: 1,
    provider: "qwen", cacheDisposition: "HIT", contentType: "audio/ogg",
    audioPolicyVersion: "qwen-prepared-01-v1|qwen3-tts-0.6b-base-int4", audioBase64: "T2dnUw==",
};
const load = (service, language = "ja") => service.audio(
    "/episode", "rev", "line1", language, 0, new AbortController().signal,
);

test("오직 Qwen 원문 첫 시도의 첫 조각만 인접 문장 ID를 전송한다", async () => {
    // 준비: 같은 요청 힌트를 각 음성 경로에 전달한다.
    for (const [voice, lang, part, retry, enabled] of [
        ["qwen-prepared-01", "ja", 0, undefined, true],
        ["qwen-prepared-02", "ja", 0, 0, true],
        ["qwen-prepared-01", "ja", 0, 1, false],
        ["qwen-prepared-01", "ja", 1, 0, false],
        ["qwen-prepared-01", "ko", 0, 0, false],
        ["marin", "ja", 0, undefined, false],
    ]) {
        const { service, calls } = client({ code: "NOVEL_SHARED_TTS_JOB_TERMINAL" }, 503);

        // 실행·검증: 합성 문구를 전달하지 않고 실패 시 다시 보내지 않는다.
        await assert.rejects(service.audio("/episode", "rev", "line1", lang, part,
            new AbortController().signal, undefined, "ko", voice, 1500, "prev", retry, ["line2", "line3"]),
        { message: "NOVEL_SHARED_TTS_JOB_TERMINAL" });
        assert.equal(calls.length, 1);
        assert.deepEqual(calls[0].batchNextSegmentIds, enabled ? ["line2", "line3"] : undefined);
        assert.ok(!("text" in calls[0]));
    }
});

// 브라우저와 React 생명주기만 대체하고 실제 화면 훅·재생기·요청 직렬화를 함께 검증한다.
function mountReader(service, {
    hash = "", base = "/episode", voice = "fish-audio-01", authenticated = true, long = false,
    catalog = translation.legacyVoiceCatalog,
} = {}) {
    const plays = [];
    const exports = {};
    const browser = Object.assign(new EventTarget(), { location: { hash } });
    const source = new URL("../../src/hooks/novel/useNovelReadAloud.ts", import.meta.url);
    const hook = ts.transpileModule(readFileSync(source, "utf8"), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    });
    const imports = {
        react: {
            useState: value => [value, () => {}], useRef: current => ({ current }),
            useCallback: callback => callback, useMemo: callback => callback(), useEffect: effect => effect(),
        },
        "@/features/novel/playback": playback,
        "@/features/novel/recovery": recovery,
        "@/features/novel/translationLanguage": translation,
        "@/hooks/novel/useNovelVoiceCatalog": { useNovelVoiceCatalog: () => catalog },
        "@/features/novel/navigationIntent": {},
        "@/services/novel/novelReaderService": { novelReaderService: service },
        "@/lib/authEvents": { AUTH_SIGN_OUT_STARTED_EVENT: "logout" },
        "@/lib/navigationEvents": { NAVIGATION_STARTED_EVENT: "navigate" },
    };

    // 실제 사용자 설정과 같은 보이스 변환 및 재생 흐름을 사용한다.
    runInNewContext(hook.outputText, {
        exports, require: name => imports[name], window: browser, document: new EventTarget(),
        performance, URL, process: { env: {} },
        Audio: class {
            play() { plays.push(this); this.onplaying?.(); }
            pause() {}
            removeAttribute() {}
            load() {}
        },
    });
    const segments = Array.from("abcd", id => ({
        id, plainJa: (long ? id.repeat(89) : id) + "。", status: "SUCCEEDED", ko: "번역 " + id,
    }));
    const reader = exports.useNovelReadAloud(base, { revision: "rev", segments }, "ko",
        authenticated, undefined, "actor", "ko", novelVoice(voice, catalog));
    return { reader, plays, browser };
}

// 호환 목록과 서버 목록을 구분하면서 기존 묶음 재생의 첫 요청 계약을 확인한다.
test("서버가 바꾼 별칭으로 복원한 원문 음성이 실제 묶음 요청에 전달된다", () => {
    // 준비
    const catalog = translation.parseVoiceCatalog({
        ...translation.legacyVoiceCatalog,
        aliases: { "fish-audio-01": "qwen-prepared-02" },
    });
    const { service, calls } = client({ code: "NOVEL_SHARED_TTS_JOB_TERMINAL" }, 503);
    const { reader } = mountReader(service, { voice: "fish-audio-01", catalog });
    assert.equal(calls.length, 0);

    // 실행
    reader.read("all");

    // 검증
    assert.equal(calls.length, 1);
    assert.equal(calls[0].language, "ja");
    assert.equal(calls[0].voice, "qwen-prepared-02");
    assert.deepEqual(calls[0].batchNextSegmentIds, ["b", "c", "d"]);
    reader.stop();
});

test("Qwen 1·2 일본어 원문은 두 사이트에서 별도 설정 없이 첫 재생부터 후속 문장을 제안한다", () => {
    // 준비: 기존 Fish 설정과 직접 선택한 Qwen 설정 모두 같은 요청으로 이어진다.
    for (const [base, voice, expected] of [
        ["/syosetu/n1234qa/episodes/8", "fish-audio-01", "qwen-prepared-01"],
        ["/syosetu/n1234qa/episodes/8", "qwen-prepared-02", "qwen-prepared-02"],
        ["/kakuyomu/12345/episodes/67890", "fish-audio-02", "qwen-prepared-02"],
        ["/kakuyomu/12345/episodes/67890", "qwen-prepared-01", "qwen-prepared-01"],
    ]) {
        const { service, calls } = client({ code: "NOVEL_SHARED_TTS_JOB_TERMINAL" }, 503);
        const { reader } = mountReader(service, { base, voice });
        assert.equal(calls.length, 0);

        // 실행
        reader.read("all");

        // 검증: 첫 응답 전에는 추가 요청을 보내지 않고 본문도 전송하지 않는다.
        assert.equal(calls.length, 1);
        assert.equal(calls[0].language, "ja");
        assert.equal(calls[0].voice, expected);
        assert.equal(calls[0].retryAttempt, 0);
        assert.deepEqual(calls[0].batchNextSegmentIds, ["b", "c", "d"]);
        assert.ok(!("text" in calls[0]));
        reader.stop();
    }
});

test("예전 비교 해시는 원문 묶음 또는 다른 보이스·번역문의 단건 정책을 바꾸지 않는다", () => {
    const base = "/syosetu/n1234qa/episodes/8";
    for (const [voice, language, hashMode, expected, batch] of [
        ["qwen-prepared-01", "ja", "single", "qwen-prepared-01", true],
        ["qwen-prepared-02", "ko", "batch", "marin", false],
        ["marin", "ja", "batch", "marin", false],
    ]) {
        // 준비
        const { service, calls } = client({ code: "NOVEL_SHARED_TTS_JOB_TERMINAL" }, 503);
        const hash = "#novel-audio-qa=" + hashMode + base;
        const { reader, browser } = mountReader(service, { base, voice, hash });

        // 실행: 이전 링크를 열고 해시가 바뀌어도 재생 전에는 호출하지 않는다.
        browser.dispatchEvent(new Event("hashchange"));
        assert.equal(calls.length, 0);
        reader.read("all", undefined, language);

        // 검증: 번역문과 기본 보이스 요청은 기존 Marin 계약대로 voice 필드를 생략한다.
        assert.equal(calls.length, 1);
        assert.equal(calls[0].language, language);
        assert.equal(calls[0].voice, expected === "marin" ? undefined : expected);
        assert.deepEqual(calls[0].batchNextSegmentIds, batch ? ["b", "c", "d"] : undefined);
        assert.ok(!("comparisonMode" in reader));
        reader.stop();
    }
});

test("로그인 전에는 Qwen 1 원문을 눌러도 음성을 요청하지 않는다", () => {
    // 준비
    const { service, calls } = client(published);
    const { reader } = mountReader(service, { authenticated: false });

    // 실행
    reader.read("all");

    // 검증
    assert.equal(calls.length, 0);
});

test("긴 문장은 단건으로 겹쳐 요청하고 묶음 결과와 저장된 음성을 재사용한다", async () => {
    // 준비: 첫 문장은 기존 묶음 합류 응답, 다른 문장은 저장된 음성으로 재생한다.
    const gates = Object.fromEntries(Array.from("abcd", id => [id, Promise.withResolvers()]));
    const signals = [];
    const flush = () => new Promise(resolve => setImmediate(resolve));
    const { service, calls } = client(async options => {
        const { segmentId } = JSON.parse(options.body);
        signals.push(options.signal);
        await gates[segmentId].promise;
        const joined = segmentId === "a"
            ? { cacheDisposition: "GENERATED", timings: { batchSize: 3, batchPosition: 1 } } : {};
        return Response.json({ body: { ...published, ...joined, segmentId, durationSeconds: 7 } });
    });
    const { reader, plays } = mountReader(service, { long: true });
    reader.read("all");
    assert.deepEqual(calls.map(call => call.segmentId), ["a"]);
    gates.a.resolve();
    await flush();
    assert.deepEqual(calls.map(call => [call.segmentId, call.afterSegmentId]), [
        ["a", undefined], ["b", undefined], ["c", "b"],
    ]);

    // 실행: 이동으로 두 대기를 취소한다. 늦은 응답이 도착해도 선택한 d만 재생한다.
    reader.jumpToSentence("d");
    assert.ok(signals.slice(1, 3).every(signal => signal.aborted));
    for (const id of "bcd") gates[id].resolve();
    await flush();
    assert.equal(plays.length, 1);

    // 검증: 중지 후 처음부터 다시 들어도 a와 d는 보유한 음성을 쓰고 취소된 두 문장만 조회한다.
    reader.stop();
    reader.read("all");
    await flush();
    assert.equal(plays.length, 2);
    assert.deepEqual(calls.map(call => call.segmentId), Array.from("abcdbc"));
    assert.ok(calls.every(call => call.voice === "qwen-prepared-01" && call.language === "ja"
        && call.retryAttempt === 0 && !("batchNextSegmentIds" in call)));
    reader.stop();
});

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

const pending = { code: "NOVEL_SHARED_TTS_PENDING", retryable: true };
const trace = "00000000-0000-0000-0000-000000000001";

// 언어·보이스·구간이 같은 요청의 시도 번호와 연속 대기 전송을 확인한다.
function original(service, signal = new AbortController().signal, attempt) {
    return service.audio("/episode", "rev", "line1", "ja", 0, signal, trace, "ko",
        "qwen-prepared-01", 5500, "prev", attempt);
}

test("서버가 확정한 단일 조각 Qwen 묶음만 다음 그룹의 경계로 사용한다", async () => {
    // 준비: 크기와 현재 위치는 함께 전달돼야 하며, 과거 저장본과 재시도는 사용하지 않는다.
    for (const [size, position, partCount, expected, cacheDisposition = "GENERATED", attempt] of [
        [2, 1, 1, true], [8, 8, 1, true], [3, 2, 1, true],
        [4, 1, 2, false], [9, 1, 1, false], [1, 1, 1, false], [3, 4, 1, false],
        [3, 0, 1, false], [3, 1.2, 1, false], ["3", 1, 1, false], [2, undefined, 1, false],
        [3, 1, 1, false, "HIT"], [3, 1, 1, false, "GENERATED", 1],
    ]) {
        const { service } = client({
            ...published, cacheDisposition, partCount, timings: { batchSize: size, batchPosition: position },
        });

        // 실행
        const part = await original(service, undefined, attempt);

        // 검증: 경계를 사용할 수 없어도 이 문장의 정상 음성은 그대로 재생한다.
        assert.equal(part.batchSize, expected ? size : undefined);
        assert.equal(part.batchPosition, expected ? position : undefined);
        assert.equal(part.blob.type, "audio/ogg");
    }
});

test("두 사이트 모두 실제 재생되는 첫 음성에서 확정 경계 다음 문장을 바로 요청한다", async () => {
    // 준비: 원래 요청은 네 문장이지만 서버는 첫 두 문장까지만 수락한다.
    for (const base of ["/syosetu/n1234qa/episodes/8", "/kakuyomu/12345/episodes/67890"]) {
        const gates = Object.fromEntries(Array.from("abcd", id => [id, Promise.withResolvers()]));
        const { service, calls } = client(async options => {
            const { segmentId } = JSON.parse(options.body);
            await gates[segmentId].promise;
            return Response.json({ body: {
                ...published, segmentId, durationSeconds: 20, cacheDisposition: "GENERATED",
                timings: { batchSize: 2, batchPosition: 1 },
            } });
        });
        const { reader, plays } = mountReader(service, { base, voice: "qwen-prepared-01" });

        // 실행: 두 번째 문장을 읽기 전에도 다음 합성이 가능해야 한다.
        reader.read("all");
        assert.deepEqual(calls[0].batchNextSegmentIds, ["b", "c", "d"]);
        gates.a.resolve();
        await new Promise(resolve => setImmediate(resolve));

        // 검증: 클라이언트가 제안한 범위와 다른 서버 경계에서 요청하며 다음 묶음의 선두는 한 번만 보낸다.
        assert.equal(plays.length, 1);
        assert.deepEqual(calls.map(call => call.segmentId), ["a", "c", "b"]);
        assert.equal(calls[1].afterSegmentId, "b");
        assert.deepEqual(calls[1].batchNextSegmentIds, ["d"]);
        assert.equal(calls[2].batchNextSegmentIds, undefined);
        reader.stop();
        for (const id of "bcd") gates[id].resolve();
    }
});

// 최초 요청 결과를 모르는 상태는 사용자 확인 없이 다른 작업으로 바꾸지 않는다.
test("Qwen 두 보이스는 연결 끊김·잘못된 응답·최종 실패를 구분하고 새 합성을 예약하지 않는다", async () => {
    const labels = readerLabels("ko");
    for (const voice of ["qwen-prepared-01", "qwen-prepared-02"]) {
        for (const [response, expected] of [
            [() => { throw new TypeError("Failed to fetch"); }, labels.audioNetwork],
            [() => new Response("invalid JSON"), labels.audioResponse],
            [() => Response.json({ body: { code: "NOVEL_SHARED_TTS_JOB_TERMINAL" } }, { status: 503 }), labels.audioTerminal],
        ]) {
            const { service, calls } = client(response);

            // 대기 실패 시에도 원래 문장과 합성 시도 번호를 보존한다.
            await assert.rejects(service.audio("/episode", "rev", "line1", "ja", 0, new AbortController().signal,
                trace, "ko", voice, undefined, undefined, 0, ["line2", "line3"]),
            error => playbackErrorLabel(error.message, labels) === expected);
            assert.equal(calls.length, 1);
            assert.equal(calls[0].retryAttempt, 0);
        }
    }
});

test("피쉬 1 선행 요청은 일시적인 503 뒤 같은 본문과 추적 ID로 한 작업에 복귀한다", async () => {
    // 준비. 첫 응답 유실, 진행 중인 작업, 두 번째 일시 장애를 차례대로 재현한다.
    const sent = [];
    const { service, calls } = client((options, index) => {
        sent.push([options.body, options.headers["X-Novel-Trace-Id"]]);
        if (index === 1) return new Response(null, { status: 503 });
        if (index === 2) return Response.json({ body: pending }, { status: 409 });
        if (index === 3) return Response.json({
            body: { code: "NOVEL_SHARED_TTS_UNAVAILABLE", retryable: true },
        }, { status: 503 });
        return Response.json({ body: published });
    });

    // 실행. 묶음 구성과 직전 문장, 남은 재생 시간까지 고정한다.
    const followers = ["line2", "line3"];
    const progress = [];
    const request = service.audio("/episode", "rev", "line1", "ja", 0, new AbortController().signal,
        trace, "ko", "qwen-prepared-01", 4800, "prev", 0, followers, stage => progress.push(stage));
    followers.pop();
    const audio = await request;

    // 검증. HTTP가 늘어나도 새 시도 번호나 단건 전환은 없다.
    assert.equal(audio.cacheHit, true);
    assert.equal(calls[0].retryAttempt, 0);
    assert.deepEqual(calls[0].batchNextSegmentIds, ["line2", "line3"]);
    assert.deepEqual(sent, Array(4).fill([sent[0][0], trace]));
    assert.deepEqual(progress, ["reconnect", "pending", "reconnect"]);
});

test("재생 중 다음 묶음의 503이 복구되면 수동 조작 없이 마지막 문장까지 이어진다", async () => {
    // 준비. c가 시작하는 묶음의 첫 응답만 실패시킨다.
    let attempts = 0;
    const { service, calls } = client(options => {
        const { segmentId } = JSON.parse(options.body);
        if (segmentId === "c" && ++attempts === 1) return new Response(null, { status: 503 });
        return Response.json({ body: {
            ...published, segmentId, durationSeconds: 20, cacheDisposition: "GENERATED",
            timings: { batchSize: 2, batchPosition: "ac".includes(segmentId) ? 1 : 2 },
        } });
    });
    const { reader, plays } = mountReader(service);

    // 실행. 두 번째 문장이 끝나도 재접속 중인 약속을 공유한다.
    reader.read("all");
    await new Promise(resolve => setImmediate(resolve));
    for (const i of [0, 1]) {
        plays[i].onended();
        await new Promise(resolve => setImmediate(resolve));
    }
    await new Promise(resolve => setTimeout(resolve, 600));

    // 검증. 같은 묶음 선두와 후속 문장이 정확히 한 번씩 재생된다.
    assert.equal(plays.length, 3);
    plays[2].onended();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(plays.length, 4);
    plays[3].onended();
    assert.equal(attempts, 2);
    const posts = calls.filter(row => row.segmentId === "c");
    assert.deepEqual(posts[1], posts[0]);
    assert.equal(posts[0].afterSegmentId, "b");
    reader.stop();
});

test("503 재연결은 두 번으로 제한하고 정지·기한·최종 실패와 다른 보이스는 유지한다", async () => {
    // 준비·실행. 영구 장애는 마지막 응답을 노출하고 요청을 더 만들지 않는다.
    const problem = { code: "NOVEL_SHARED_TTS_UNAVAILABLE", retryable: true };
    const limited = client(problem, 503);
    await assert.rejects(original(limited.service), { message: problem.code });
    assert.equal(limited.calls.length, 3);

    // 취소 및 누적 기한 확인. 첫 503 응답까지 기다린 시간을 다시 부여하지 않는다.
    const controller = new AbortController();
    const stopped = client(problem, 503);
    const active = original(stopped.service, controller.signal);
    await new Promise(resolve => setImmediate(resolve));
    controller.abort();
    await assert.rejects(active, { name: "AbortError" });
    assert.equal(stopped.calls.length, 1);
    let now = 0;
    const late = client(() => {
        now = 210_000;
        return Response.json({ body: problem }, { status: 503 });
    }, 200, { performance: { now: () => now } });
    await assert.rejects(original(late.service), { message: "NOVEL_SHARED_TTS_WAIT_LIMIT" });
    assert.equal(late.calls.length, 1);

    // 검증. 종료된 합성, 저장 오류, 재시도 금지, 사용자 재시도, 다른 보이스는 재접속 대상에서 제외한다.
    for (const [body, invoke] of [
        [{ ...problem, code: "NOVEL_SHARED_TTS_JOB_TERMINAL" }, original],
        [{ ...problem, code: "NOVEL_AUDIO_STORE_UNAVAILABLE" }, original],
        [{ ...problem, retryable: false }, original],
        [problem, service => original(service, undefined, 1)],
        [problem, load],
    ]) {
        const single = client(body, 503);
        await assert.rejects(invoke(single.service));
        assert.equal(single.calls.length, 1);
    }
});

test("같은 Qwen 원문 대기를 이어가며 40초 넘은 전체 응답 시간을 기록한다", async () => {
    // 각 HTTP가 독립적으로 끝나도 재생 시계는 첫 요청 시점부터 측정한다.
    for (const attempt of [undefined, 2]) {
        let now = 0;
        const bodies = [];
        const { service, calls } = client((options, index) => {
            bodies.push([options.headers["X-Novel-Trace-Id"], options.body]);
            now += index < 3 ? 18_000 : 6_000;
            return index < 3 ? Response.json({ body: pending }, { status: 409 }) : Response.json({ body: published });
        }, 200, { performance: { now: () => now } });

        // 성공한 조각 하나만 재생기에 반환한다.
        const result = await original(service, undefined, attempt);
        assert.equal(result.transport.requestToHeadersMs, 42_000);
        assert.equal(result.transport.traceId, trace);
        assert.equal(calls.length, 3);
        assert.equal(calls[0].retryAttempt, attempt ?? 0);
        assert.equal(calls[0].bufferMs, 5500);
        assert.equal(calls[0].afterSegmentId, "prev");
        assert.deepEqual(bodies, Array(3).fill([trace, bodies[0][1]]));
    }
});

test("재시도 가능한 409 진행 응답 외에는 새 대기 요청을 보내지 않는다", async () => {
    // 별도 오류, 잘못된 상태, 재시도 불가, 기본 보이스를 구분한다.
    for (const [body, status, play] of [
        [{ ...pending, code: "SOURCE_REVISION_CHANGED" }, 409, original],
        [pending, 503, original],
        [{ ...pending, retryable: false }, 409, original],
        [pending, 409, load],
    ]) {
        const { service, calls } = client(body, status);
        await assert.rejects(play(service), { message: body.code });
        assert.equal(calls.length, 1);
    }
});

test("원문은 90초를 넘어서도 같은 묶음의 진행 상태를 추적한다", async () => {
    // 준비. 여덟 번 대기한 뒤 마지막 응답에서 음성을 돌려준다.
    let now = 0;
    const { service, calls } = client((options, count) => {
        now += 18_000;
        return count <= 8 ? Response.json({ body: pending }, { status: 409 }) : Response.json({ body: published });
    }, 200, { performance: { now: () => now } });

    // 실행 및 검증. 시도 번호와 묶음, 문장 위치를 다시 만들지 않는다.
    const audio = await original(service);
    assert.equal(audio.segmentId, published.segmentId);
    assert.equal(calls.length, 9);
    for (const call of calls) assert.deepEqual(call, calls[0]);
});

test("연속 대기는 HTTP마다 210초를 갱신하지 않고 같은 유료 시도를 보존한다", async () => {
    // 각 요청은 제한보다 짧지만 누적 응답이 원래 기한을 넘긴다.
    let now = 0;
    const { service, calls } = client(() => {
        now += 18_000;
        return Response.json({ body: pending }, { status: 409 });
    }, 200, { performance: { now: () => now } });

    // 기한 이후에는 새 HTTP가 없고 합성 실패 확정 코드도 반환하지 않는다.
    await assert.rejects(original(service), { message: "NOVEL_SHARED_TTS_WAIT_LIMIT" });
    assert.equal(calls.length, 12);
    assert.ok(calls.every(call => call.retryAttempt === 0));
});

test("즉시 돌아오는 진행 응답은 횟수를 제한하고 대기 중 정지 시 전송을 중단한다", async () => {
    // 비정상 응답은 제한된 횟수만 지연시켜 다시 확인한다.
    const limited = client(pending, 409);
    const start = performance.now();
    await assert.rejects(original(limited.service), { message: "NOVEL_SHARED_TTS_WAIT_LIMIT" });
    assert.equal(limited.calls.length, 6);
    assert.ok(performance.now() - start >= 400);

    // 대기 타이머 중 재생 의사가 사라지면 같은 작업의 재조회도 중단한다.
    const controller = new AbortController();
    const stopped = client(pending, 409);
    const active = original(stopped.service, controller.signal);
    await new Promise(resolve => setTimeout(resolve, 10));
    controller.abort();
    await assert.rejects(active, { name: "AbortError" });
    assert.equal(stopped.calls.length, 1);
});


test("잘못된 시도 번호와 취소된 원문 요청은 전송하지 않는다", async () => {
    // 범위를 벗어난 값이 null로 직렬화되거나 동기 클라이언트로 해석되지 않게 한다.
    const { service, calls } = client(published);
    for (const attempt of [-1, 32, 0.5, NaN]) {
        await assert.rejects(original(service, undefined, attempt), { message: "INVALID_AUDIO_RETRY_ATTEMPT" });
    }

    // 이전 재생 의사가 끝났으면 새 요청이나 이어받기도 시작하지 않는다.
    const controller = new AbortController();
    controller.abort();
    await assert.rejects(original(service, controller.signal), { name: "AbortError" });
    assert.equal(calls.length, 0);
});

test("연결을 이어가는 중 정지하면 늦은 성공 응답도 버린다", async () => {
    // 첫 대기가 끝난 뒤 두 번째 응답 도중 원문 재생을 취소한다.
    const controller = new AbortController();
    const { service, calls } = client((options, index) => {
        if (index === 1) return Response.json({ body: pending }, { status: 409 });
        controller.abort();
        return Response.json({ body: published });
    });

    // 응답을 받았더라도 재생기로 넘기지 않고 다음 전송을 금지한다.
    await assert.rejects(original(service, controller.signal), { name: "AbortError" });
    assert.deepEqual(calls.map(call => call.retryAttempt), [0, 0]);
});
