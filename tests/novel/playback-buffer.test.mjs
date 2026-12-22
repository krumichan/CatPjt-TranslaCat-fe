import assert from "node:assert/strict";
import test from "node:test";
import { NovelPlayback } from "../../src/features/novel/playback.ts";

const flush = () => new Promise(resolve => setImmediate(resolve));

/** 실제 길이와 공유 Qwen 정책이 있는 응답으로 앞쪽 조각의 준비 순서를 재현한다. */
function setup(responses = {}, allowOpeningLookahead = false, allowContinuousLookahead = false,
    deferColdOpeningFollowUp = false, synthesisMode, autoPlaying = true, allowBatchOverlap = false) {
    const queue = Array.from("abcdefghij", id => ({ id, plainJa: `${id}。` }));
    const clip = {
        blob: new Blob(["opus"], { type: "audio/ogg" }),
        partCount: 1,
        durationSeconds: 7,
        audioPolicyVersion: "qwen-prepared-01-v1|qwen3-tts-0.6b-base-int4",
    };
    const calls = [];
    const audios = [];
    const plays = [];
    const states = [];
    let nowMs = 0;
    const player = new NovelPlayback({
        allowOpeningLookahead,
        allowContinuousLookahead,
        deferColdOpeningFollowUp,
        allowBatchOverlap,
        synthesisMode,
        fetchAudio: (id, _language, _part, signal, _bufferMs, afterSegmentId, retryAttempt, batchNextSegmentIds, onWait) => {
            calls.push({ id, signal, afterSegmentId, retryAttempt, batchNextSegmentIds, onWait });
            const response = responses[id];
            return (typeof response === "function" ? response(afterSegmentId) : response?.promise) ?? Promise.resolve(clip);
        },
        createAudio: () => {
            const audio = {
                duration: clip.durationSeconds,
                currentTime: 0,
                play: async () => { plays.push(audio); if (autoPlaying) audio.onplaying?.(); },
                pause: () => audio.onpause?.(),
                removeAttribute() {},
                load() {},
            };
            audios.push(audio);
            return audio;
        },
        createUrl: () => "blob:audio",
        revokeUrl() {},
        now: () => nowMs,
        onChange: state => states.push(state),
    });
    return { player, queue, clip, calls, audios, plays, states, elapse: ms => { nowMs += ms; } };
}

// 직전 음성이 끝날 때 d가 아직 합성 중인 재생을 만든다.
async function reachColdBoundary(responses) {
    const h = setup(responses);
    h.player.start(h.queue, "ja");
    await flush();

    for (let i = 0; i < 3; i++) {
        h.audios[i].onended();
        await flush();
    }
    return h;
}

test("an empty Qwen buffer registers only the direct successor against the missing segment", async () => {
    // 준비: 첫 세 문장 뒤의 요청은 아직 응답이 없고, 그 다음 조각은 선행 저장을 기다린다.
    const current = Promise.withResolvers();
    const successor = Promise.withResolvers();
    const h = await reachColdBoundary({ d: current, e: successor });

    // 검증: 사용자가 대기하는 동안 서버에 직전 문장 조건을 붙여 다음 한 건만 보낸다.
    assert.deepEqual(h.calls.slice(3).map(c => [c.id, c.afterSegmentId]), [["d", undefined], ["e", "d"]]);
    assert.equal(h.states.at(-1).status, "loading");
    assert.equal(h.plays.length, 3);

    // 실행: d가 재생되는 동안 e의 대기를 같은 요청으로 이어간다.
    current.resolve(h.clip);
    await flush();
    assert.equal(h.states.at(-1).segmentId, "d");
    assert.equal(h.calls.filter(c => c.id === "e").length, 1);
    h.player.stop();
    assert.equal(h.calls.at(-1).signal.aborted, true);
    successor.resolve(h.clip);
    await flush();
    assert.equal(h.plays.length, 4);
    assert.equal(h.calls.length, 5);
});

test("a declined conditional Qwen successor waits for the current clip before one normal fetch", async () => {
    // 준비: 선행 확인이 거절돼도 현재 문장을 건너뛰거나 미리 합성하지 않는다.
    const current = Promise.withResolvers();
    const successor = Promise.withResolvers();
    const h = await reachColdBoundary({ d: current, e: after => after ? successor.promise : Promise.resolve(h.clip) });
    successor.reject(new Error("NOVEL_AUDIO_READ_AHEAD_UNAVAILABLE"));
    await flush();
    assert.deepEqual(h.calls.filter(c => c.id === "e").map(c => c.afterSegmentId), ["d"]);

    // 실행 및 검증: 서버에서 합성을 제출하지 않은 경우에만 일반 요청 한 번을 허용한다.
    current.resolve(h.clip);
    await flush();
    assert.deepEqual(h.calls.filter(c => c.id === "e").map(c => c.afterSegmentId), ["d", undefined]);
    assert.equal(h.states.at(-1).segmentId, "d");
    h.player.dispose();
});

test("conditional failure after a short clip never starts a duplicate paid synthesis", async () => {
    // 준비: d가 끝나도 e 응답이 없으면 기존 요청을 이어받는다.
    const current = Promise.withResolvers();
    const successor = Promise.withResolvers();
    const h = await reachColdBoundary({ d: current, e: successor });
    current.resolve(h.clip);
    await flush();
    h.audios[3].onended();
    await flush();

    // 실행 및 검증: 실제 합성 실패는 명시적 재시도를 기다린다.
    successor.reject(new Error("NOVEL_SHARED_TTS_JOB_TERMINAL"));
    await flush();
    assert.equal(h.states.at(-1).status, "error");
    assert.deepEqual(h.calls.filter(c => c.id === "e").map(c => c.afterSegmentId), ["d"]);
    assert.equal(h.calls.length, 5);
    h.player.dispose();
});


test("Qwen recovers one declined conditional fetch even if the playing clip has already ended", async () => {
    // 준비: 선행 확인 응답이 재생 중인 짧은 문장보다 늦어 다음 문장이 현재 위치로 바뀐다.
    const current = Promise.withResolvers();
    const successor = Promise.withResolvers();
    const h = await reachColdBoundary({
        d: current,
        e: after => after ? successor.promise : Promise.resolve(h.clip),
    });
    current.resolve(h.clip);
    await flush();
    h.audios[3].onended();
    await flush();

    // 실행: 대기 중이던 같은 요청을 이어받아 미접수 거절만 일반 경로로 넘긴다.
    successor.reject(new Error("NOVEL_AUDIO_READ_AHEAD_UNAVAILABLE"));
    await flush();

    // 검증: 다음 문장으로 넘어가도 순서를 지키고 같은 후속 합성은 중복 접수하지 않는다.
    assert.equal(h.states.at(-1).segmentId, "e");
    assert.deepEqual(h.calls.filter(c => c.id === "e").map(c => c.afterSegmentId), ["d", undefined]);
    h.player.dispose();
});

test("stopping during starvation cancels both waits and never replays a late reply", async () => {
    // 준비 및 실행: 현재 문장과 저장 조건을 건 다음 문장이 대기하는 동안 정지한다.
    const current = Promise.withResolvers();
    const successor = Promise.withResolvers();
    const h = await reachColdBoundary({ d: current, e: successor });
    h.player.stop();

    // 검증: 지연된 성공과 미접수 응답 어느 쪽도 새 합성 요청이나 재생을 만들지 않는다.
    assert.deepEqual(h.calls.slice(3).map(c => c.signal.aborted), [true, true]);
    current.resolve(h.clip);
    successor.reject(new Error("NOVEL_AUDIO_READ_AHEAD_UNAVAILABLE"));
    await flush();
    assert.equal(h.states.at(-1).status, "idle");
    assert.equal(h.calls.length, 5);
    assert.equal(h.plays.length, 3);
});

test("a long Qwen paragraph does not speculate past its unknown number of parts", async () => {
    // 준비: 단일 조각 길이를 넘는 문장의 첫 요청을 대기시킨다.
    const current = Promise.withResolvers();
    const h = setup({ d: current });
    h.queue[3].plainJa = "文".repeat(401);
    h.player.start(h.queue, "ja");
    await flush();

    // 실행 및 검증: 분할 정보가 올 때까지 다음 문장을 접수하지 않는다.
    for (let i = 0; i < 3; i++) {
        h.audios[i].onended();
        await flush();
    }
    assert.deepEqual(h.calls.map(c => c.id), ["a", "b", "c", "d"]);
    h.player.dispose();
    current.resolve(h.clip);
    await flush();
});

test("Qwen starts after its initial buffer and replenishes by available playback time", async () => {
    // 준비: 세 번째 조각이 도착하기 전에는 목표 분량에 미치지 않는다.
    const third = Promise.withResolvers();
    const h = setup({ c: third });
    h.player.start(h.queue, "ja");
    await flush();
    assert.equal(h.audios.length, 1);
    assert.equal(h.plays.length, 0);
    assert.deepEqual(h.calls.map(call => call.id), ["a", "b", "c"]);

    // 실행: 세 번째 조각으로 재생을 시작한 뒤 목표 분량까지 연속으로 채운다.
    third.resolve(h.clip);
    await flush();
    assert.equal(h.states.at(-1).status, "playing");
    assert.deepEqual(h.calls.map(call => call.id), ["a", "b", "c", "d", "e", "f"]);

    // 검증: 현재 위치와 배속을 바꿔 재생 가능한 시간이 줄어들 때만 다음 요청을 시작한다.
    h.audios[0].currentTime = 5;
    h.audios[0].ontimeupdate();
    await flush();
    assert.deepEqual(h.calls.map(call => call.id), ["a", "b", "c", "d", "e", "f", "g"]);
    h.player.setRate(2);
    h.audios[0].ontimeupdate();
    await flush();
    assert.equal(h.calls.at(-1).id, "j");
    h.player.dispose();
});

test("Qwen keeps an in-flight later clip during a natural handoff", async () => {
    // 준비: 네 번째 조각을 준비하는 동안 첫 번째 조각이 끝난다.
    const fourth = Promise.withResolvers();
    const h = setup({ d: fourth });
    h.player.start(h.queue, "ja");
    await flush();
    const pending = h.calls.at(-1);
    assert.equal(pending.id, "d");

    // 실행: 이미 준비된 두 번째 조각으로 자동 전환한다.
    h.audios[0].onended();
    await flush();
    assert.equal(h.states.at(-1).segmentId, "b");
    assert.equal(pending.signal.aborted, false);

    // 검증: 같은 합성을 다시 요청하지 않고 취소는 명시적인 정지에만 전파한다.
    assert.equal(h.calls.filter(call => call.id === "d").length, 1);
    h.player.stop();
    assert.equal(pending.signal.aborted, true);
    fourth.resolve(h.clip);
    await flush();
    assert.equal(h.states.at(-1).status, "idle");
});

test("Qwen starts a short range as soon as every available part is prepared", async () => {
    // 준비 / 실행: 두 조각밖에 없는 범위는 초기 시간 목표보다 짧다.
    const h = setup();
    h.player.start(h.queue.slice(0, 2), "ja");
    await flush();

    // 검증: 존재하지 않는 세 번째 응답을 기다리지 않고 재생한다.
    assert.equal(h.states.at(-1).segmentId, "a");
    assert.deepEqual(h.calls.map(call => call.id), ["a", "b"]);
    h.player.dispose();
});

test("pausing during the Qwen startup buffer cancels preparation without playing", async () => {
    // 준비: 첫 조각은 받았지만 두 번째 조각을 기다리고 있다.
    const second = Promise.withResolvers();
    const h = setup({ b: second });
    h.player.start(h.queue, "ja");
    await flush();
    assert.deepEqual(h.calls.map(call => call.id), ["a", "b"]);

    // 실행: 사용자가 일시정지한 뒤 이미 취소된 응답이 늦게 도착한다.
    h.player.pause();
    second.resolve(h.clip);
    await flush();

    // 검증: 미디어 재생이나 다음 합성이 시작되지 않는다.
    assert.equal(h.calls[1].signal.aborted, true);
    assert.equal(h.plays.length, 0);
    assert.equal(h.states.at(-1).status, "paused");
    assert.equal(h.calls.length, 2);
    h.player.dispose();
});

test("Qwen adapts its first buffer to the measured generation time after the cold start", async () => {
    // 같은 재생 길이에서 두 번째 조각의 생성 시간만 바꿔 시작 시점을 비교한다.
    for (const [warmFetchMs, playsAfterSecond] of [[4036, true], [8000, false]]) {
        const first = Promise.withResolvers();
        const second = Promise.withResolvers();
        const third = Promise.withResolvers();
        const h = setup({ a: first, b: second, c: third });

        // 첫 조각의 긴 콜드 스타트는 다음 조각의 생성 시간을 추정할 때 사용하지 않는다.
        h.player.start(h.queue, "ja");
        h.elapse(20000);
        first.resolve({ ...h.clip, cacheHit: false, durationSeconds: 3.38 });
        await flush();
        assert.equal(h.plays.length, 0);

        h.elapse(warmFetchMs);
        second.resolve({ ...h.clip, cacheHit: false, durationSeconds: 3.54 });
        await flush();

        // 생성이 빠를 때는 두 조각으로 재생하고, 느리면 다음 조각이 올 때까지 기다린다.
        assert.equal(h.plays.length > 0, playsAfterSecond);
        assert.deepEqual(h.calls.map(call => call.id), ["a", "b", "c"]);
        if (!playsAfterSecond) {
            h.elapse(5300);
            third.resolve({ ...h.clip, cacheHit: false, durationSeconds: 7.86 });
            await flush();
            assert.equal(h.states.at(-1).status, "playing");
        }

        h.player.dispose();
        third.resolve(h.clip);
    }
});

test("Qwen starts from one freshly generated clip when it covers the next fetch estimate", async () => {
    for (const scenario of [
        { age: 9000, wait: 1200, cacheHit: false, length: 2, rate: 1, starts: true },
        { age: 9000, wait: 1200, cacheHit: false, length: 2, rate: 1, remoteCache: true, starts: false },
        { age: 10000, wait: 1200, cacheHit: false, length: 2, rate: 1, starts: false },
        { age: 9000, wait: 1200, cacheHit: true, length: 2, rate: 1, starts: false },
        { age: 9000, wait: 5200, cacheHit: false, length: 2, rate: 1, starts: false },
        { age: 9000, wait: 1200, cacheHit: false, length: 20, rate: 1, starts: false },
        { age: 9000, wait: 1200, cacheHit: false, length: 2, rate: 2, starts: false },
    ]) {
        // 준비: 창 열기가 첫 조각만 생성한다. 재생 버튼을 누를 때까지 다음 조각은 접수하지 않는다.
        const first = Promise.withResolvers();
        const second = Promise.withResolvers();
        const h = setup({ a: first, b: second });
        h.queue[1].plainJa = "字".repeat(scenario.length);
        h.player.setRate(scenario.rate);
        h.player.prepareFirst(h.queue[0], "ja");
        first.resolve({
            ...h.clip,
            cacheHit: scenario.cacheHit,
            freshSynthesis: !scenario.remoteCache,
            transport: { requestToHeadersMs: scenario.wait - 25, bodyReadMs: 25 },
        });
        await flush();
        h.elapse(scenario.age);
        assert.deepEqual(h.calls.map(call => call.id), ["a"]);

        // 실행과 검증: 새 합성의 실측과 남은 재생 시간이 충분할 때만 다음 응답보다 먼저 재생한다.
        h.player.start(h.queue, "ja");
        await flush();
        assert.equal(h.plays.length > 0, scenario.starts, JSON.stringify(scenario));
        assert.deepEqual(h.calls.map(call => call.id), ["a", "b"]);
        h.player.dispose();
        second.resolve(h.clip);
    }
});

test("a cached follow-up cannot use the first clip estimate to start before an unmeasured third clip", async () => {
    // 첫 조각의 길이는 조기 시작에 부족하고, 두 번째는 생성 시간을 알 수 없는 캐시 응답이다.
    const first = Promise.withResolvers();
    const second = Promise.withResolvers();
    const third = Promise.withResolvers();
    const h = setup({ a: first, b: second, c: third });
    h.player.start(h.queue, "ja");
    first.resolve({
        ...h.clip,
        durationSeconds: 4,
        cacheHit: false,
        freshSynthesis: true,
        transport: { requestToHeadersMs: 1000, bodyReadMs: 25 },
    });
    second.resolve({ ...h.clip, cacheHit: true });
    await flush();

    // 두 조각의 합이 짧은 목표를 넘더라도 미측정 구간 앞에서는 기존 시작 버퍼를 적용한다.
    assert.deepEqual(h.calls.map(call => call.id), ["a", "b", "c"]);
    assert.equal(h.plays.length, 0);
    h.player.dispose();
    third.resolve(h.clip);
});

test("Qwen opening prepares a single part without playing and shares it with play", async () => {
    // 창을 다시 열거나 첫 조각이 준비 도중에 재생을 눌러도 같은 합성을 공유한다.
    const first = Promise.withResolvers();
    const h = setup({ a: first });
    h.player.prepareFirst(h.queue[0], "ja");
    h.player.prepareFirst(h.queue[0], "ja");
    await flush();

    assert.deepEqual(h.calls.map(call => call.id), ["a"]);
    assert.equal(h.audios.length, 0);
    assert.equal(h.states.length, 0);

    h.player.start(h.queue, "ja");
    assert.equal(h.calls[0].signal.aborted, false);
    first.resolve(h.clip);
    await flush();

    // 첫 조각은 한 건뿐이고 나머지 준비와 미디어 시작은 재생 버튼을 누른 뒤에 일어난다.
    assert.equal(h.calls.filter(call => call.id === "a").length, 1);
    assert.equal(h.states.at(-1).status, "playing");
    h.player.dispose();
});

test("starting an opening request prepares one follow-up and excludes its dependency wait from the startup estimate", async () => {
    // 창을 열 때는 첫 조각만 접수한다. 나머지는 사용자가 재생을 누를 때까지 대기한다.
    const first = Promise.withResolvers();
    const second = Promise.withResolvers();
    const third = Promise.withResolvers();
    const h = setup({ a: first, b: second, c: third }, true);
    h.player.prepareFirst(h.queue[0], "ja");
    assert.deepEqual(h.calls.map(call => call.id), ["a"]);

    // 첫 HTTP 요청을 유지하면서 선행 문단 조건을 건 다음 요청 한 건을 보낸다.
    h.player.start(h.queue, "ja");
    assert.deepEqual(h.calls.map(call => [call.id, call.afterSegmentId]), [["a", undefined], ["b", "a"]]);
    assert.equal(h.plays.length, 0);
    first.resolve({ ...h.clip, durationSeconds: 4, cacheHit: false });
    await flush();
    assert.equal(h.plays.length, 0);

    // 별도 집계된 4초를 따뜻한 워커의 생성 시간에 더하지 않는다. 7초 연속 분량이 준비되면 재생 가능하다.
    second.resolve({
        ...h.clip, durationSeconds: 3, cacheHit: false, predecessorWaitMs: 4000,
        transport: { requestToHeadersMs: 5000, bodyReadMs: 10 },
    });
    await flush();
    assert.equal(h.states.at(-1).status, "playing");
    assert.equal(h.calls.filter(call => call.id === "b").length, 1);
    assert.equal(h.calls.at(-1).id, "c");
    h.player.dispose();
    third.resolve(h.clip);
});

test("a declined follow-up uses the normal path once after the first clip", async () => {
    // 선행 조각을 찾지 못한 서버는 두 번째 합성을 접수하지 않았다는 계약 오류를 반환한다.
    const first = Promise.withResolvers();
    const early = Promise.withResolvers();
    const h = setup({ a: first, b: after => after ? early.promise : Promise.resolve(h.clip) }, true);
    h.player.prepareFirst(h.queue[0], "ja");
    h.player.start(h.queue, "ja");
    first.resolve(h.clip);
    await flush();
    early.reject(new Error("NOVEL_AUDIO_READ_AHEAD_UNAVAILABLE"));
    await flush();

    // 첫 조각을 받은 뒤 일반 요청 한 건으로 이어받고 적용 불가 응답은 재생 오류로 남기지 않는다.
    assert.deepEqual(h.calls.filter(call => call.id === "b").map(call => call.afterSegmentId), ["a", undefined]);
    assert.equal(h.states.at(-1).status, "playing");
    h.player.dispose();
});

test("closing while the opening follow-up is pending cancels only the follow-up", async () => {
    // 첫 조각을 기다리며 사용자가 누른 재생에는 다음 조각 한 건이 연결돼 있다.
    const first = Promise.withResolvers();
    const second = Promise.withResolvers();
    const h = setup({ a: first, b: second }, true);
    h.player.prepareFirst(h.queue[0], "ja");
    h.player.start(h.queue, "ja");
    h.player.closeReader();
    first.resolve(h.clip);
    second.resolve(h.clip);
    await flush();

    // 다시 열 때 첫 합성을 공유할 수 있지만 닫힌 화면은 어떤 음성도 재생하지 않는다.
    assert.deepEqual(h.calls.map(call => [call.id, call.signal.aborted]), [["a", false], ["b", true]]);
    assert.equal(h.plays.length, 0);
    assert.equal(h.states.at(-1).status, "idle");
});

test("closing and reopening shares the first pending synthesis without playing or fetching more", async () => {
    // 첫 조각이 합성 중일 때 창을 닫고, 같은 문단에서 다시 연다.
    const first = Promise.withResolvers();
    const h = setup({ a: first });
    h.player.prepareFirst(h.queue[0], "ja");
    h.player.closeReader();
    h.player.prepareFirst(h.queue[0], "ja");
    first.resolve(h.clip);
    await flush();

    assert.deepEqual(h.calls.map(call => call.id), ["a"]);
    assert.equal(h.calls[0].signal.aborted, false);
    assert.equal(h.audios.length, 0);
    assert.equal(h.states.at(-1).status, "idle");
});

test("changing the opening position invalidates the old response without reopening it", async () => {
    // 요청한 첫 조각이 오기 전에 다른 문단을 선택한다.
    const previous = Promise.withResolvers();
    const h = setup({ a: previous });
    h.player.prepareFirst(h.queue[0], "ja");
    h.player.prepareFirst(h.queue[1], "ja");
    previous.resolve(h.clip);
    await flush();

    // 이전 조각은 취소되고 덮어쓰지 않는다. 정지 시에도 새 위치가 자동으로 재접수되지 않는다.
    assert.deepEqual(h.calls.map(call => call.id), ["a", "b"]);
    assert.equal(h.calls[0].signal.aborted, true);
    assert.equal(h.plays.length, 0);
    h.player.stop();
    assert.equal(h.states.at(-1).status, "idle");
});

test("reopening the Qwen window reuses a completed first part", async () => {
    // 완성된 첫 조각의 Blob 캐시는 창을 닫아도 같은 회차에서 재사용한다.
    const h = setup();
    h.player.prepareFirst(h.queue[0], "ja");
    await flush();
    h.player.stop();
    h.player.prepareFirst(h.queue[0], "ja");
    await flush();

    assert.deepEqual(h.calls.map(call => call.id), ["a"]);
    assert.equal(h.audios.length, 0);
    h.player.dispose();
});

// 두 요청의 도착 순서와 재생 이벤트를 각각 제어한다.
function pipelineFixture() {
    const clips = Object.fromEntries(Array.from("abcdefghij", id => [id, Promise.withResolvers()]));
    const h = setup(clips, false, true, false, "batch");
    const requests = () => h.calls.map(({ id, afterSegmentId }) => [id, afterSegmentId]);
    return { ...h, clips, requests };
}

test("Qwen chooses the closer of two sentence boundaries, never cuts text, and limits each synthesis", () => {
    // 준비: 줄바꿈은 공급자 입력 상한에만 세고, 목표는 일본어 본문 글자 수로 비교한다.
    for (const [lengths, expected] of [
        [[50, 30, 14, 30], ["b", "c"]],
        [[50, 30, 28], ["b"]],
        [[50, 30, 20], ["b"]],
        [[40, 15, 69], ["b"]],
        [[40, 15, 68], ["b", "c"]],
        [[91, 3], undefined],
        [[60, 30, 12], ["b"]],
        [[10, 10, 10, 10, 10, 10, 10, 10, 5], ["b", "c", "d", "e", "f", "g", "h"]],
    ]) {
        const h = pipelineFixture();
        const queue = lengths.map((length, i) => ({ ...h.queue[i], plainJa: "𠮷".repeat(length) }));

        // 실행·검증: 글자 수가 같을 때는 짧은 쪽을 택하고, 요청 두 건 상한은 그대로다.
        h.player.start(queue, "ja");
        assert.deepEqual(h.calls[0].batchNextSegmentIds, expected, JSON.stringify(lengths));
        assert.equal(h.calls.length, 2);
        h.player.stop();
        assert.ok(h.calls.every(call => call.signal.aborted));
        h.player.dispose();
    }
});

test("Qwen leaves a punctuation-only separator out of both neighboring groups", () => {
    // 준비: 발음되지 않을 수 있는 한 줄을 사이에 둔다.
    const h = pipelineFixture();
    h.queue[2].plainJa = "「……」";

    // 실행·검증: 빈 발화에 다른 문장의 일부를 배정하지 않는다.
    h.player.start(h.queue, "ja");
    assert.deepEqual(h.calls[0].batchNextSegmentIds, ["b"]);
    assert.equal(h.calls[1].batchNextSegmentIds, undefined);
    h.player.start(h.queue.slice(2), "ja");
    assert.equal(h.calls[2].batchNextSegmentIds, undefined);
    h.player.dispose();
});

test("Qwen sends no group before play or for translation, and resets the range on a sentence jump", async () => {
    // 준비: 현재 줄 하나를 준비해도 자동으로 뒤 문장을 합성하지 않는다.
    const h = pipelineFixture();
    h.player.prepareFirst(h.queue[0], "ja");
    assert.equal(h.calls[0].batchNextSegmentIds, undefined);
    h.player.start(h.queue, "ja");
    assert.deepEqual(h.calls[1].batchNextSegmentIds, Array.from("cdefghi"));

    // 실행: 스크롤해서 선택한 문장부터만 이어 읽고, 앞 요청은 늦게 응답시킨다.
    h.player.start(h.queue.slice(7), "ja");
    assert.deepEqual(h.calls[2].batchNextSegmentIds, ["i", "j"]);
    assert.ok(h.calls.slice(0, 2).every(call => call.signal.aborted));
    for (const id of "abihj") h.clips[id].resolve(h.clip);
    await flush();
    assert.equal(h.states.at(-1).segmentId, "h");

    // 검증: 실제 길이를 기준으로 양방향 10초 이동이 동작한다.
    h.player.seekBy(10);
    await flush();
    assert.equal(h.states.at(-1).segmentId, "i");
    assert.equal(h.audios.at(-1).currentTime, 3);
    h.player.seekBy(-10);
    await flush();
    assert.equal(h.states.at(-1).segmentId, "h");
    assert.equal(h.audios.at(-1).currentTime, 0);
    assert.equal(h.calls.length, 5);
    h.player.start(h.queue, "ko");
    assert.equal(h.calls.at(-1).batchNextSegmentIds, undefined);
    h.player.dispose();
});

test("single synthesis is the default even for Qwen with conditional lookahead enabled", async () => {
    // 준비: 플레이어 생성 시 묶음 모드를 지정하지 않는다.
    const first = Promise.withResolvers();
    const second = Promise.withResolvers();
    const third = Promise.withResolvers();
    const h = setup({ a: first, b: second, c: third }, false, true, true);
    h.player.start(h.queue, "ja");
    h.elapse(80_766);
    assert.deepEqual(h.calls.map(call => call.id), ["a"]);

    // 실행·검증: 기존 첫 요청 기한 보호와 인접 요청 겹치기만 유지한다.
    first.resolve(h.clip);
    await flush();
    assert.deepEqual(h.calls.map(call => [call.id, call.afterSegmentId]), [
        ["a", undefined], ["b", undefined], ["c", "b"],
    ]);
    assert.ok(h.calls.every(call => call.batchNextSegmentIds === undefined));
    h.player.stop();
    assert.ok(h.calls.slice(1).every(call => call.signal.aborted));
    second.resolve(h.clip);
    third.resolve(h.clip);
    await flush();
    assert.equal(h.plays.length, 0);
});

test("explicit batch mode starts the next Qwen request only after a cold opening and still overlaps its successor", async () => {
    // 준비: 첫 합성 대기 80.766초를 다음 문장의 90초 기한에 포함하면 후속 요청이 실패한다.
    const first = Promise.withResolvers();
    const second = Promise.withResolvers();
    const third = Promise.withResolvers();
    const h = setup({ a: first, b: second, c: third }, false, true, true, "batch");
    h.player.start(h.queue.slice(0, 3), "ja");
    h.elapse(80_766);
    assert.deepEqual(h.calls.map(call => call.id), ["a"]);
    assert.deepEqual(h.calls[0].batchNextSegmentIds, ["b", "c"]);

    // 실행: 첫 응답 뒤에는 두 번째 요청과 그 다음 조건부 요청이 동시에 준비된다.
    first.resolve({ ...h.clip, durationSeconds: 2.8, cacheHit: false });
    await flush();
    assert.deepEqual(h.calls.slice(1).map(call => [call.id, call.afterSegmentId]), [["b", undefined], ["c", "b"]]);
    h.elapse(12_000);
    second.resolve({ ...h.clip, durationSeconds: 16, cacheHit: false });
    await flush();

    // 검증: 첫 문장 종료 후 바로 다음 문장을 재생하고 이미 준비한 작업을 다시 요청하지 않는다.
    assert.equal(h.states.at(-1).firstAudioPlayingMs, 92_766);
    assert.equal(h.states.at(-1).firstAudioBufferMs, 12_000);
    h.audios[0].onended();
    await flush();
    assert.equal(h.states.at(-1).segmentId, "b");
    assert.equal(h.calls.length, 3);
    h.player.dispose();
    third.resolve(h.clip);
    await flush();
});

test("a stopped Qwen opening cannot enqueue a follower or play a late prepared response", async () => {
    // 준비: 열기와 재생이 같은 원문 요청을 공유하는 경우에도 첫 응답을 기다린다.
    const first = Promise.withResolvers();
    const h = setup({ a: first }, true, true, true);
    h.player.prepareFirst(h.queue[0], "ja");
    h.player.start(h.queue, "ja");

    // 실행·검증: 정지 뒤 늦은 응답은 재생과 추가 합성 모두 시작할 수 없다.
    h.player.stop();
    first.resolve(h.clip);
    await flush();
    assert.equal(h.calls[0].signal.aborted, true);
    assert.equal(h.calls.length, 1);
    assert.equal(h.plays.length, 0);
    assert.equal(h.states.at(-1).status, "idle");
});

test("retry before the first sound measures from the new click and preserves terminal attempt semantics", async () => {
    // 준비: 종료된 첫 요청과 사용자가 다시 누르기까지의 시간을 분리한다.
    const first = Promise.withResolvers();
    const retry = Promise.withResolvers();
    const responses = { a: first };
    const h = setup(responses, false, true, true);
    h.player.start(h.queue.slice(0, 2), "ja");
    h.elapse(90_000);
    first.reject(new Error("NOVEL_SHARED_TTS_DEADLINE"));
    await flush();
    assert.equal(h.states.at(-1).status, "error");

    // 실행: 같은 재시도 연타는 한 번만 접수하며 다음 문장은 첫 응답 이후에 준비한다.
    h.elapse(45_000);
    responses.a = retry;
    h.player.retry();
    h.player.retry();
    assert.deepEqual(h.calls.map(call => [call.id, call.retryAttempt]), [["a", undefined], ["a", 1]]);
    h.elapse(3_400);
    retry.resolve(h.clip);
    await flush();

    // 검증: 첫 응답과 실제 첫 소리는 마지막 재시도 시각에서 계산한다.
    assert.equal(h.states.at(-1).firstAudioResponseMs, 3_400);
    assert.equal(h.states.at(-1).firstAudioPlayingMs, 3_400);
    assert.equal(h.calls.at(-1).id, "b");
    assert.equal(h.calls.at(-1).afterSegmentId, undefined);
    h.player.dispose();
});

test("a decode failure before sound discards old response metrics but retries using the cached clip", async () => {
    // 준비: 첫 응답과 디코드 시각을 기록한 뒤 시작 버퍼를 채우던 중 오류가 난다.
    const first = Promise.withResolvers();
    const second = Promise.withResolvers();
    const h = setup({ a: first, b: second }, false, true, true);
    h.player.start(h.queue.slice(0, 2), "ja");
    h.elapse(1_500);
    first.resolve({ ...h.clip, transport: { requestToHeadersMs: 1_300, bodyReadMs: 200 } });
    await flush();
    h.elapse(100);
    h.audios[0].oncanplay();
    h.audios[0].onerror();
    assert.equal(h.states.at(-1).firstAudioPlayableMs, 1_600);

    // 실행: 다시 누르면 첫 문장의 메모리 캐시만 사용하고 이전 시도의 측정값을 지운다.
    h.elapse(30_000);
    h.player.retry();
    await flush();
    assert.equal(h.calls.filter(call => call.id === "a").length, 1);
    assert.equal(h.states.at(-1).firstAudioResponseMs, 0);
    assert.equal(h.states.at(-1).firstAudioHeadersMs, null);
    assert.equal(h.states.at(-1).firstAudioDecodeMs, null);
    assert.equal(h.states.at(-1).firstAudioCacheHit, true);

    // 검증: 새 미디어의 준비와 첫 재생 시각은 이번 시도만 반영한다.
    h.elapse(50);
    h.audios[1].oncanplay();
    second.resolve(h.clip);
    await flush();
    assert.equal(h.states.at(-1).firstAudioPlayableMs, 50);
    assert.equal(h.states.at(-1).firstAudioPlayingMs, 50);
    assert.equal(h.plays.length, 1);
    h.player.dispose();
});

// 확정된 묶음과 실제 playing 이벤트를 독립적으로 제어한다.
function confirmedGroups(autoPlaying = true, overlap = false) {
    const clips = Object.fromEntries(Array.from("abcdefghij", id => [id, Promise.withResolvers()]));
    const h = setup(clips, false, true, true, "batch", autoPlaying, overlap);
    h.queue.forEach(segment => { segment.plainJa = "字".repeat(30); });
    const head = { ...h.clip, durationSeconds: 21, batchSize: 3, batchPosition: 1 };
    const ids = () => h.calls.map(call => call.id);
    return { ...h, clips, head, ids };
}

test("첫 묶음에 6초 이상 있으면 후속 저장을 기다리지 않고 playing 이후만 다음 묶음을 요청한다", async () => {
    // 준비. 첫 합성의 기동 시간은 같은 묶음에 속한 두 번째 문장의 전달 시간과 무관하다.
    const h = confirmedGroups(false);
    h.player.start(h.queue, "ja");
    h.clips.a.resolve({ ...h.head, durationSeconds: 6, cacheHit: false, freshSynthesis: true,
        transport: { requestToHeadersMs: 33000, bodyReadMs: 20 } });
    await flush();

    // 실행 전에는 다음 묶음을 접수하지 않는다. 재생이 시작되면 현재 묶음의 뒤 문장과 병행한다.
    assert.equal(h.plays.length, 1);
    assert.deepEqual(h.ids(), ["a"]);
    h.audios[0].onplaying();
    await flush();
    assert.deepEqual(h.ids(), ["a", "d", "b"]);
    h.player.dispose();
});

test("재생 배속을 적용한 실제 여유가 6초 미만이면 첫 묶음도 다음 문장을 기다린다", async () => {
    const h = confirmedGroups();
    h.player.setRate(2);
    h.player.start(h.queue, "ja");
    h.clips.a.resolve({ ...h.head, durationSeconds: 10, cacheHit: false, freshSynthesis: true });
    await flush();

    // 다음 문장이 확보되기 전에 재생하거나 다음 묶음으로 넘어가지 않는다.
    assert.equal(h.plays.length, 0);
    assert.equal(h.ids().includes("b"), true);
    assert.equal(h.ids().includes("d"), false);
    h.player.dispose();
});

test("선행 묶음 두 개의 범위가 같으면 짧은 쪽에 한 문장을 남긴다", async () => {
    // 준비. 100자에 가까운 99·78자보다 86·91자가 고르게 이어진다.
    const h = confirmedGroups(false);
    const lengths = [30, 30, 30, 29, 27, 30, 13, 15, 21, 42];
    h.queue.forEach((item, i) => { item.plainJa = "語".repeat(lengths[i]); });
    h.player.start(h.queue, "ja");
    h.clips.a.resolve(h.head);
    await flush();
    assert.deepEqual(h.ids(), ["a"]);

    // 실행. 계산용으로 읽은 뒤 문장은 합성 요청에 넣지 않는다.
    h.audios[0].onplaying();
    assert.deepEqual(h.calls[1].batchNextSegmentIds, ["e", "f"]);
    assert.deepEqual(h.ids(), ["a", "d", "b"]);
    h.player.dispose();
});

test("90자로 줄일 때 한 묶음이 더 필요하면 선행 목표 100자를 유지한다", async () => {
    // 준비. 85·50·75자 세 구간 대신 98·112자 두 구간으로 읽을 수 있다.
    const h = confirmedGroups(false);
    const lengths = [30, 30, 30, 24, 61, 13, 27, 10, 75, 1];
    h.queue.forEach((item, i) => { item.plainJa = "語".repeat(lengths[i]); });
    h.player.start(h.queue.slice(0, 9), "ja");
    h.clips.a.resolve(h.head);
    await flush();

    // 실행과 검증. 첫 선행 요청의 끝은 f이며 그 뒤의 새 요청은 아직 없다.
    h.audios[0].onplaying();
    assert.deepEqual(h.calls[1].batchNextSegmentIds, ["e", "f"]);
    assert.deepEqual(h.ids(), ["a", "d", "b"]);
    h.player.dispose();
});

test("첫 묶음은 그대로 두고 다음 선행 묶음에서 짧은 구간을 줄인다", async () => {
    // 준비. 이전에 54자만 남았던 경계의 문장 길이를 사용한다. 실제 원문은 포함하지 않는다.
    const h = confirmedGroups(false);
    const lengths = [22, 64, 14, 22, 64, 14, 29, 11, 70, 16];
    h.queue.forEach((item, i) => { item.plainJa = "語".repeat(lengths[i]); });
    h.player.start(h.queue, "ja");
    assert.deepEqual(h.calls[0].batchNextSegmentIds, ["b"]);

    // 실행. 서버가 선택한 첫 묶음의 재생 전에는 다음 합성을 시작하지 않는다.
    h.clips.a.resolve({ ...h.head, batchSize: 2 });
    await flush();
    assert.deepEqual(h.ids(), ["a"]);
    h.audios[0].onplaying();
    assert.deepEqual(h.calls[1].batchNextSegmentIds, ["d", "e"]);
    h.player.dispose();

    // 검증. 같은 22·64·14자도 선행 합성에서는 100자 경계를 선택한다.
    const next = confirmedGroups(false);
    next.queue.forEach((item, i) => { item.plainJa = "語".repeat(i < 3 ? 30 : lengths[i]); });
    next.player.start(next.queue, "ja");
    next.clips.a.resolve(next.head);
    await flush();
    next.audios[0].onplaying();
    assert.deepEqual(next.calls[1].batchNextSegmentIds, ["e", "f"]);
    assert.equal(next.calls[1].afterSegmentId, "c");
    assert.deepEqual(next.ids(), ["a", "d", "b"]);
    next.player.dispose();
});

test("a confirmed batch opens the next head on playing even with the current R2 read pending", async () => {
    // 준비: 첫 응답이 와도 실제 재생 이벤트 전에는 후속 합성을 접수하지 않는다.
    const h = confirmedGroups(false);
    h.player.start(h.queue, "ja");
    h.clips.a.resolve(h.head);
    await flush();
    assert.deepEqual(h.ids(), ["a"]);

    // 실행: 첫 재생과 반복 이벤트가 와도 다음 묶음의 요청은 하나뿐이다.
    h.audios[0].onplaying();
    h.audios[0].onplaying();
    h.audios[0].ontimeupdate();
    assert.deepEqual(h.ids(), ["a", "d", "b"]);
    assert.equal(h.calls[1].afterSegmentId, "c");
    assert.deepEqual(h.calls[1].batchNextSegmentIds, ["e", "f"]);
    assert.equal(h.calls[2].batchNextSegmentIds, undefined);

    // 검증: 다음 묶음이 먼저 도착해도 재생바는 아직 듣지 못하는 구간을 건너뛰지 않는다.
    h.clips.d.resolve(h.head);
    await flush();
    assert.equal(h.states.at(-1).bufferedSegments, 1);
    assert.deepEqual(h.ids(), ["a", "d", "b"]);
    h.player.dispose();
});

test("short batches stop startup at the confirmed end and never queue two future groups", async () => {
    // 준비: 서버가 세 문장 제안 중 두 문장만 수락하고 나머지는 R2에서 내려준다.
    const h = confirmedGroups();
    h.player.start(h.queue, "ja");
    h.clips.a.resolve({ ...h.head, durationSeconds: 1, batchSize: 2 });
    await flush();
    assert.deepEqual(h.ids(), ["a", "b"]);
    assert.equal(h.plays.length, 0);

    // 실행: 실제 경계 c에서 시작한 묶음이 모두 준비돼도 f는 그 묶음을 재생할 때까지 대기한다.
    h.clips.b.resolve({ ...h.clip, durationSeconds: 1, cacheHit: true });
    h.clips.c.resolve({ ...h.head, durationSeconds: 1 });
    h.clips.d.resolve(h.clip);
    h.clips.e.resolve(h.clip);
    await flush();
    assert.equal(h.plays.length, 1);
    assert.equal(h.calls[2].afterSegmentId, "b");
    assert.deepEqual(h.calls[2].batchNextSegmentIds, ["d", "e"]);
    h.audios[0].onended();
    await flush();
    assert.equal(h.states.at(-1).segmentId, "b");
    assert.ok(!h.ids().includes("f"));

    // 검증: c가 실제 재생되는 시점에만 다음 f를 예약한다.
    h.audios[1].onended();
    await flush();
    assert.equal(h.states.at(-1).segmentId, "c");
    assert.deepEqual(h.ids(), ["a", "b", "c", "d", "e", "f"]);
    assert.equal(h.calls.at(-1).afterSegmentId, "e");
    h.player.dispose();
});

test("pause cancels both slots, resume reuses the group, and a sentence jump discards old replies", async () => {
    // 준비: R2 조회와 다음 묶음이 진행 중인 상태에서 일시정지한다.
    const h = confirmedGroups();
    h.player.start(h.queue, "ja");
    h.clips.a.resolve(h.head);
    await flush();
    h.player.pause();
    assert.deepEqual(h.ids(), ["a", "d", "b"]);
    assert.ok(h.calls.slice(1).every(call => call.signal.aborted));

    // 실행: 재개 후 다른 문장으로 이동하고 이전 요청을 늦게 완료한다.
    await h.player.resume();
    assert.deepEqual(h.ids().slice(3), ["d", "b"]);
    h.player.start(h.queue.slice(9), "ja");
    h.clips.b.resolve(h.clip);
    h.clips.d.resolve(h.head);
    h.clips.j.resolve(h.clip);
    await flush();

    // 검증: 새 위치 앞의 문장과 사용자가 중지한 요청은 다시 재생하지 않는다.
    assert.ok(h.calls.slice(3, 5).every(call => call.signal.aborted));
    assert.deepEqual(h.ids().slice(5), ["j"]);
    assert.equal(h.states.at(-1).segmentId, "j");
    h.player.dispose();
});

test("an early group failure is reported at the actual boundary and never auto-resubmitted", async () => {
    // 준비: 후속 오류가 현재 묶음의 준비보다 먼저 도착한다.
    const h = confirmedGroups();
    h.player.start(h.queue, "ja");
    h.clips.a.resolve(h.head);
    await flush();
    assert.equal(h.ids()[1], "d");
    h.clips.d.reject(new Error("NOVEL_SHARED_TTS_WAIT_LIMIT"));
    h.clips.b.resolve(h.clip);
    h.clips.c.resolve(h.clip);
    await flush();

    // 실행·검증: 앞의 세 문장은 모두 정상 재생하고 d에 도달할 때 오류로 멈춘다.
    for (const id of "abc") {
        assert.equal(h.states.at(-1).segmentId, id);
        h.audios.at(-1).onended();
        await flush();
    }
    assert.equal(h.states.at(-1).error, "NOVEL_SHARED_TTS_WAIT_LIMIT");
    assert.equal(h.ids().filter(id => id === "d").length, 1);
    h.player.dispose();
});

test("Qwen overlaps only one adjacent successor after the user presses play", async () => {
    // 준비: 창을 연 것만으로는 두 번째 합성을 시작하지 않는다.
    const h = pipelineFixture();
    h.player.prepareFirst(h.queue[0], "ja");
    assert.deepEqual(h.requests(), [["a", undefined]]);

    // 실행: 첫 응답을 받은 뒤에만 다음 순서로 대기 범위가 이동한다.
    h.player.start(h.queue, "ja");
    assert.deepEqual(h.requests(), [["a", undefined], ["b", "a"]]);
    h.clips.a.resolve(h.clip);
    await flush();
    assert.deepEqual(h.requests(), [["a", undefined], ["b", "a"], ["c", "b"]]);
    assert.equal(h.plays.length, 0);

    // 검증: 첫 재생이 시작된 뒤에도 인접 조건을 유지하며 중복 미디어 이벤트를 합친다.
    h.clips.b.resolve(h.clip);
    await flush();
    h.clips.c.resolve(h.clip);
    await flush();
    assert.equal(h.plays.length, 1);
    h.audios[0].ontimeupdate();
    h.audios[0].onended();
    await flush();
    assert.deepEqual(h.requests().slice(3), [["d", "c"], ["e", "d"]]);
    assert.equal(h.states.at(-1).segmentId, "b");

    h.player.pause();
    assert.ok(h.calls.slice(3).every(call => call.signal.aborted));
    h.clips.e.resolve(h.clip);
    h.clips.d.resolve(h.clip);
    await flush();
    assert.equal(h.calls.length, 5);
    assert.equal(h.plays.length, 2);
    h.player.dispose();
});

test("an early cached successor cannot skip its unresolved predecessor", async () => {
    // 준비: 뒤쪽 캐시가 앞 문장보다 먼저 돌아온다.
    const h = pipelineFixture();
    h.player.start(h.queue, "ja");
    h.clips.b.resolve({ ...h.clip, cacheHit: true });
    await flush();
    assert.deepEqual(h.requests(), [["a", undefined], ["b", "a"]]);
    assert.equal(h.states.at(-1).bufferedSeconds, 0);
    assert.equal(h.plays.length, 0);

    // 실행·검증: 빠진 자리가 채워진 뒤에만 연속 준비 범위를 늘린다.
    h.clips.a.resolve(h.clip);
    await flush();
    assert.deepEqual(h.requests().slice(2), [["c", undefined], ["d", "c"]]);
    h.clips.c.resolve(h.clip);
    await flush();
    assert.equal(h.states.at(-1).segmentId, "a");
    assert.equal(h.calls.filter(call => call.id === "b").length, 1);
    h.player.dispose();
});

test("a terminal conditional failure survives a natural handoff without a new submission", async () => {
    // 준비: 재생이 다음 문장으로 이동한 뒤에 앞서 요청한 후속 문장이 실패한다.
    const h = pipelineFixture();
    h.player.start(h.queue, "ja");
    for (const id of "abc") {
        h.clips[id].resolve(h.clip);
        await flush();
    }
    h.audios[0].onended();
    await flush();
    assert.equal(h.calls.at(-1).id, "e");
    h.clips.e.reject(new Error("NOVEL_SHARED_TTS_JOB_TERMINAL"));
    await flush();

    // 실행: 앞쪽 조각을 끝까지 읽은 후 실패한 지점에서 멈춘다.
    h.clips.d.resolve(h.clip);
    await flush();
    h.audios[1].onended();
    await flush();
    h.audios[2].onended();
    await flush();
    h.audios[3].onended();
    await flush();

    // 검증: e의 실패가 소실되거나 f를 요청해 순서를 건너뛰지 않는다.
    assert.equal(h.states.at(-1).error, "NOVEL_SHARED_TTS_JOB_TERMINAL");
    assert.deepEqual(h.requests().slice(4), [["e", "d"]]);
    h.player.dispose();
});

// 묶음 선두 b의 실패보다 b를 기다리던 c의 실패가 먼저 도착하는 순서를 재현한다.
async function failedGroup(firstError, followerError, grouped = true) {
    const clips = { b: Promise.withResolvers(), c: Promise.withResolvers() };
    const h = setup(clips, false, true, true, "batch");
    if (!grouped) h.queue[1].plainJa = "文".repeat(90);
    h.player.start(h.queue.slice(0, 3), "ja");
    await flush();
    assert.deepEqual(h.calls[1].batchNextSegmentIds, grouped ? ["c"] : undefined);
    assert.deepEqual(h.calls.map(call => [call.id, call.afterSegmentId]), [
        ["a", undefined], ["b", undefined], ["c", "b"],
    ]);

    // 조건부 요청이 이미 완료되면 선행 실패 시점의 취소로 제거할 수 없다.
    clips.c.reject(new Error(followerError));
    await flush();
    clips.b.reject(new Error(firstError));
    await flush();
    h.audios[0].onended();
    await flush();
    assert.equal(h.states.at(-1).error, firstError);
    assert.equal(h.calls.length, 3);

    // 명시적 재시도가 일어나기 전에는 새 요청이 없어야 한다.
    clips.b = Promise.withResolvers();
    clips.c = Promise.withResolvers();
    return { ...h, clips };
}

test("a confirmed group failure cannot strand a dependent successor after a manual retry", async () => {
    // 준비: 사용자가 실패한 b를 다시 누른다. c의 시도 번호는 올리지 않는다.
    const terminal = "NOVEL_SHARED_TTS_JOB_TERMINAL";
    const h = await failedGroup(terminal, terminal);
    h.player.retry();
    h.player.retry();
    assert.deepEqual(h.calls.slice(3).map(call => [call.id, call.retryAttempt]), [["b", 1]]);

    // 실행: b가 복구되면 c를 이전과 동일한 시도 번호로만 한 번 확인한다.
    h.clips.b.resolve(h.clip);
    await flush();
    assert.equal(h.states.at(-1).segmentId, "b");
    assert.deepEqual(h.calls.slice(4).map(call => [call.id, call.retryAttempt ?? 0]), [["c", 0]]);

    // 검증: 문장 경계에서 같은 결과를 재사용하고 c를 건너뛰지 않는다.
    h.clips.c.resolve({ ...h.clip, cacheHit: true });
    await flush();
    h.audios[1].onended();
    await flush();
    assert.equal(h.states.at(-1).segmentId, "c");
    assert.equal(h.calls.length, 5);
    h.player.dispose();
});

test("a retry never reopens unrelated, uncertain or ungrouped conditional failures", async () => {
    const terminal = "NOVEL_SHARED_TTS_JOB_TERMINAL";
    for (const [firstError, followerError, grouped] of [
        [terminal, terminal, false],
        [terminal, "NOVEL_SHARED_TTS_DEADLINE", true],
        [terminal, "NOVEL_SHARED_TTS_WAIT_LIMIT", true],
        [terminal, "NOVEL_AUDIO_STORE_UNAVAILABLE", true],
        ["NOVEL_HTTP_503", terminal, true],
        ["NOVEL_SHARED_TTS_WAIT_LIMIT", "NOVEL_SHARED_TTS_WAIT_LIMIT", true],
    ]) {
        // 준비·실행: b가 수동 복구돼도 독립 오류나 응답 불명인 c는 자동으로 재접수하지 않는다.
        const h = await failedGroup(firstError, followerError, grouped);
        h.player.retry();
        h.clips.b.resolve(h.clip);
        await flush();
        h.audios[1].onended();
        await flush();

        // 검증: c의 최초 오류와 요청 횟수를 유지한다.
        assert.equal(h.states.at(-1).error, followerError);
        assert.equal(h.calls.filter(call => call.id === "c").length, 1);
        h.player.dispose();
    }
});

test("the recovery of a dependent sentence never increments its attempt or retries its own failure", async () => {
    // 준비: 같은 만료 응답 뒤 b를 명시적으로 다시 시도한다.
    const expired = "NOVEL_SHARED_TTS_DEADLINE";
    const h = await failedGroup(expired, expired);
    h.player.retry();
    h.clips.b.resolve(h.clip);
    await flush();

    // 실행·검증: c가 일반 요청에서도 실패하면 현재 문장 도달 후 사용자 조작까지 그대로 멈춘다.
    h.clips.c.reject(new Error(expired));
    await flush();
    h.audios[1].onended();
    await flush();
    assert.equal(h.states.at(-1).error, expired);
    assert.deepEqual(h.calls.filter(call => call.id === "c").map(call => call.retryAttempt ?? 0), [0, 0]);
    h.player.dispose();
});

test("a retried lead must succeed before a dependent sentence is released", async () => {
    // 준비: 사용자 재시도 중 선두 요청이 다시 실패하거나 취소된다.
    const terminal = "NOVEL_SHARED_TTS_JOB_TERMINAL";
    const h = await failedGroup(terminal, terminal);
    h.player.retry();
    h.clips.b.reject(new Error("NOVEL_HTTP_503"));
    await flush();
    assert.equal(h.states.at(-1).status, "error");

    // 실행·검증: 통신 오류 후 동일 키 재조회 중 정지하면 뒤늦은 성공도 c를 재개할 수 없다.
    h.clips.b = Promise.withResolvers();
    h.player.retry();
    h.player.stop();
    h.clips.b.resolve(h.clip);
    await flush();
    assert.deepEqual(h.calls.slice(3).map(call => [call.id, call.retryAttempt]), [["b", 1], ["b", 1]]);
    assert.equal(h.plays.length, 1);
    h.player.dispose();
});

test("the conditional successor is cancelled when the earlier request fails", async () => {
    // 준비·실행: 선행 요청이 확정 실패하면 아직 도착하지 않은 후속 요청도 취소한다.
    const h = pipelineFixture();
    h.player.start(h.queue, "ja");
    h.clips.a.resolve(h.clip);
    await flush();
    h.clips.b.reject(new Error("NOVEL_SHARED_TTS_JOB_TERMINAL"));
    await flush();

    // 검증: 이미 받은 a는 읽을 수 있고, 실패 문장을 건너뛰지 않는다.
    assert.deepEqual(h.requests().slice(2), [["c", "b"]]);
    assert.equal(h.calls[2].signal.aborted, true);
    h.clips.c.resolve(h.clip);
    await flush();
    h.audios[0].onended();
    await flush();
    assert.equal(h.states.at(-1).status, "error");
    assert.equal(h.calls.length, 3);
    h.player.dispose();
});

test("a rejected dependency never reissues another speculative request for that pair", async () => {
    // 준비: 앞 문장을 기다리던 중 선행 관계만 거절된다.
    const h = pipelineFixture();
    h.player.start(h.queue, "ja");
    h.clips.b.reject(new Error("NOVEL_AUDIO_READ_AHEAD_UNAVAILABLE"));
    await flush();
    h.clips.b = Promise.withResolvers();

    // 실행·검증: 앞선 응답이 도착한 뒤 일반 요청을 단 한 번 허용한다.
    h.clips.a.resolve(h.clip);
    await flush();
    assert.deepEqual(h.requests().filter(([id]) => id === "b"), [["b", "a"], ["b", undefined]]);
    h.player.stop();
    assert.ok(h.calls.slice(2).every(call => call.signal.aborted));
    h.player.dispose();
});

test("Qwen does not pre-submit past a potentially split paragraph or a non-Japanese request", async () => {
    // 준비: 긴 원문은 첫 응답의 partCount를 받기 전까지 다음 문장을 알 수 없다.
    const h = pipelineFixture();
    h.queue[0].plainJa = "あ".repeat(401);
    h.player.start(h.queue, "ja");
    assert.deepEqual(h.requests(), [["a", undefined]]);
    h.clips.a.resolve({ ...h.clip, partCount: 2 });
    await flush();
    assert.deepEqual(h.requests().slice(0, 2), [["a", undefined], ["a", undefined]]);
    assert.equal(h.calls[2]?.afterSegmentId, undefined);
    h.player.dispose();

    // 번역은 같은 사용자 조작에서도 첫 요청만 보낸다.
    const translated = pipelineFixture();
    translated.player.start(translated.queue, "ko");
    assert.deepEqual(translated.requests(), [["a", undefined]]);
    translated.player.dispose();
});

test("a direct seek cancels both pipeline slots and ignores their late replies", async () => {
    // 준비: 연속 재생을 기다리던 중 아직 준비되지 않은 위치로 이동한다.
    const h = pipelineFixture();
    h.player.start(h.queue, "ja");
    h.player.skip(4);
    assert.deepEqual(h.requests(), [["a", undefined], ["b", "a"], ["e", undefined], ["f", "e"]]);
    assert.ok(h.calls.slice(0, 2).every(call => call.signal.aborted));

    // 실행·검증: 이전 위치의 응답이 뒤늦게 도착해도 새 위치를 덮거나 선합성을 늘리지 않는다.
    h.clips.b.resolve(h.clip);
    h.clips.a.resolve(h.clip);
    await flush();
    assert.equal(h.plays.length, 0);
    assert.equal(h.calls.length, 4);
    for (const id of "efg") {
        h.clips[id].resolve(h.clip);
        await flush();
    }
    assert.equal(h.states.at(-1).segmentId, "e");
    assert.deepEqual(h.requests().slice(4), [["g", "f"], ["h", "g"], ["i", "h"]]);
    h.player.stop();
    assert.ok(h.calls.slice(-2).every(call => call.signal.aborted));
    h.player.dispose();
});

test("a full Qwen episode stays ordered and bounded while synthesis trails playback", async () => {
    // 준비: 두 요청까지만 열어 두고 먼저 재생이 소진되는 시점을 반복한다.
    const h = pipelineFixture();
    h.player.start(h.queue, "ja");
    const played = [];
    for (const [index, segment] of h.queue.entries()) {
        assert.ok(h.calls.length - index <= 2);
        assert.equal(h.calls[index].id, segment.id);
        h.clips[segment.id].resolve(h.clip);
        await flush();

        // 실행: 준비된 음성은 전부 소진하고 다음 응답까지 기다린다.
        while (h.states.at(-1).status === "playing") {
            assert.ok(played.length < h.queue.length);
            played.push(h.states.at(-1).segmentId);
            h.audios.at(-1).onended();
            await flush();
        }
    }

    // 검증: 캐시가 없는 구간에서 문장별 한 번만 요청하고 순서대로 끝낸다.
    assert.deepEqual(played, h.queue.map(item => item.id));
    assert.equal(h.calls.length, h.queue.length);
    assert.equal(h.states.at(-1).status, "ended");
    h.player.dispose();
});

test("콜드 시작 때 여섯 문장을 세 문장부터 준비하고 후속 대기 상태가 앞 문장 표시를 덮지 않는다", async () => {
    // 15자 문장 여섯 개가 기존 90자 묶음에 들어가는 경우다.
    const first = Promise.withResolvers();
    const next = Promise.withResolvers();
    const h = setup({ a: first, d: next }, false, true, true, "batch", true, true);
    for (const item of h.queue) item.plainJa = item.id.repeat(15);

    // 첫 묶음과 선두 조건이 걸린 후속 묶음만 준비한다. 사용자 연타로 추가 요청을 만들지 않는다.
    h.player.start(h.queue.slice(0, 6), "ja");
    h.player.start(h.queue.slice(0, 6), "ja");
    assert.deepEqual(h.calls.map(x => [x.id, x.afterSegmentId, x.batchNextSegmentIds]), [
        ["a", undefined, ["b", "c"]], ["d", "a", ["e", "f"]],
    ]);
    h.calls[0].onWait("pending");
    h.calls[1].onWait("queue");
    assert.equal(h.states.at(-1).audioWait, "pending");

    // 중단 후에는 늦게 돌아온 서버 상태나 성공 응답을 재생하지 않는다.
    h.player.stop();
    h.calls[0].onWait("reconnect");
    first.resolve(h.clip);
    next.resolve(h.clip);
    await flush();
    assert.equal(h.states.at(-1).status, "idle");
    assert.equal(h.states.at(-1).audioWait, null);
    assert.equal(h.plays.length, 0);
    assert.equal(h.calls.length, 2);
});

test("묶음 선두의 저장 전에는 다음 한 묶음만 조건부로 대기하고 정지하면 둘 다 취소한다", async () => {
    // 준비: 각 묶음은 두 문장이다.
    const first = Promise.withResolvers();
    const next = Promise.withResolvers();
    const h = setup({ a: first, c: next }, false, true, true, "batch", true, true);
    for (const item of h.queue) item.plainJa = item.id.repeat(45);

    // 실행: 중복 클릭해도 현재와 다음 선두만 한 번씩 요청한다.
    h.player.start(h.queue, "ja");
    h.player.start(h.queue, "ja");
    await flush();
    assert.deepEqual(h.calls.map(x => [x.id, x.afterSegmentId, x.batchNextSegmentIds]), [
        ["a", undefined, ["b"]], ["c", "a", ["d"]],
    ]);

    // 검증: 정지 후 늦은 응답은 재생·추가 요청을 일으키지 않는다.
    h.player.stop();
    assert.ok(h.calls.every(x => x.signal.aborted));
    first.resolve(h.clip);
    next.resolve(h.clip);
    await flush();
    assert.equal(h.calls.length, 2);
    assert.equal(h.plays.length, 0);
});

test("묶음 선두 조건이 거절되면 실제 경계에서 재생을 이어간다", async () => {
    // 준비: 예상 경계는 b이지만 서버는 a만 단건으로 반환한다.
    const first = Promise.withResolvers();
    const h = setup({
        a: first, c: id => id === "a" ? Promise.reject(new Error("NOVEL_AUDIO_READ_AHEAD_UNAVAILABLE")) : null,
    }, false, true, true, "batch", true, true);
    for (const item of h.queue) item.plainJa = item.id.repeat(45);
    h.player.start(h.queue.slice(0, 3), "ja");
    await flush();
    assert.deepEqual(h.calls.map(x => x.id), ["a", "c"]);

    // 실행·검증: 조기 거절된 요청이 실제 낭독을 실패로 바꾸거나 문장을 건너뛰지 않는다.
    first.resolve(h.clip);
    await flush();
    for (const id of ["a", "b", "c"]) {
        assert.equal(h.states.at(-1).segmentId, id);
        h.audios.at(-1).onended();
        await flush();
    }
    assert.equal(h.states.at(-1).status, "ended");
    assert.equal(h.plays.length, 3);
});

test("원문 재생 중 저장 구간이 이어지면 40초보다 먼 첫 미스만 앞당긴다", async () => {
    // 준비: 76.72초까지 저장된 11문장과 준비되지 않은 다음 묶음을 구분한다.
    const responses = {};
    const h = setup(responses, true, true, true, "batch", false, true);
    const queue = Array.from("abcdefghijklmnopqr", id => ({ id, plainJa: id.repeat(31) }));
    for (const [i, { id }] of queue.entries()) {
        responses[id] = () => Promise.resolve({
            ...h.clip, durationSeconds: i === 10 ? 6.72 : 7, cacheHit: i < 11,
            ...(i === 11 ? { batchSize: 3, batchPosition: 1, freshSynthesis: true } : {}),
        });
    }

    // 실행: 재생 전의 버퍼는 늘리지 않는다. 첫 playing에서부터 저장 구간을 확인한다.
    h.player.start(queue, "ja");
    await flush();
    assert.ok(!h.calls.some(call => call.id === "l"));
    h.audios[0].onplaying();
    await flush();

    // 검증: 현재 문장 이동 없이 첫 미스가 도착하고, 뒤 묶음은 연쇄 접수하지 않는다.
    assert.deepEqual(h.calls.map(call => call.id).sort(), Array.from("abcdefghijkl"));
    assert.equal(h.states.at(-1).segmentId, "a");
    h.audios[0].ontimeupdate();
    await flush();
    assert.equal(h.calls.length, 12);
    h.player.dispose();
});

test("저장 구간 탐색은 90초 또는 16조각에서 멈추고 조건 미확인 시 40초를 지킨다", async () => {
    // 준비: 저장 여부와 재생 경로가 명시된 경우만 추가 여유를 허용한다.
    for (const [durationSeconds, cacheHit, overlap, expected] of [
        [10, true, true, 9], [2, true, true, 16], [12, undefined, true, 4], [12, true, false, 4],
    ]) {
        const responses = {};
        const h = setup(responses, true, true, true, "batch", true, overlap);
        const queue = Array.from("abcdefghijklmnopqr", id => ({ id, plainJa: id.repeat(31) }));
        for (const { id } of queue) responses[id] = () => Promise.resolve({ ...h.clip, durationSeconds, cacheHit });

        // 실행: 시작 버퍼가 채워진 뒤의 요청 수를 확인한다.
        h.player.start(queue, "ja");
        await flush();

        // 검증: 재생 목표에 도달한 뒤의 묶음은 열지 않는다.
        assert.deepEqual(h.calls.map(call => call.id).sort(), queue.slice(0, expected).map(item => item.id));
        h.player.dispose();
    }
});

test("저장 구간 뒤의 첫 미스는 재생 정지 시 취소하고 늦은 응답으로 다음 합성을 열지 않는다", async () => {
    // 준비: 첫 60초 뒤의 응답을 열어 둔다.
    const responses = {};
    const h = setup(responses, true, true, true, "batch", true, true);
    for (const item of h.queue) item.plainJa = item.id.repeat(31);
    let finish;
    for (const { id } of h.queue) {
        responses[id] = () => id === "g"
            ? new Promise(resolve => { finish = resolve; })
            : Promise.resolve({ ...h.clip, durationSeconds: 10, cacheHit: true });
    }

    // 실행: 미스 요청을 대기하던 중 정지한 다음, 늦은 완료를 전달한다.
    h.player.start(h.queue, "ja");
    await flush();
    const miss = h.calls.find(call => call.id === "g");
    assert.ok(miss);
    h.player.stop();
    finish({ ...h.clip, cacheHit: false, batchSize: 2, batchPosition: 1 });
    await flush();

    // 검증: 중단 이후에는 새 합성도 재생도 시작되지 않는다.
    assert.equal(miss.signal.aborted, true);
    assert.equal(h.calls.length, 7);
    assert.equal(h.plays.length, 1);
    assert.equal(h.states.at(-1).status, "idle");
    h.player.dispose();
});

test("확정 묶음의 마지막 6초에는 진행 중인 긴 단건 뒤 한 요청만 조건부로 기다린다", async () => {
    // 준비: 짧은 두 문장 뒤 96자 단건과 다음 묶음이 이어지는 운영 순서다.
    const h = confirmedGroups(true, true);
    h.queue[2].plainJa = "音".repeat(96);
    h.player.start(h.queue, "ja");
    h.clips.a.resolve({ ...h.head, batchSize: 2 });
    h.clips.b.resolve({ ...h.clip, cacheHit: true, durationSeconds: 8 });
    await flush();
    assert.equal(h.calls.find(call => call.id === "c").batchNextSegmentIds, undefined);
    assert.ok(!h.ids().includes("d"));

    // 실행: 마지막 문장에 진입해도 남은 시간이 길면 다음 요청을 앞당기지 않는다.
    h.audios[0].onended();
    await flush();
    assert.ok(!h.ids().includes("d"));
    h.audios[1].currentTime = 2;
    h.audios[1].ontimeupdate();
    h.audios[1].ontimeupdate();
    await flush();

    // 검증: 서버가 직전 단건을 확인하도록 하고, 정지하면 두 대기 모두 취소한다.
    assert.equal(h.calls.filter(call => call.id === "d").length, 1);
    assert.equal(h.calls.at(-1).afterSegmentId, "c");
    assert.ok(!h.ids().includes("e"));
    h.player.stop();
    for (const call of h.calls.filter(item => item.id === "c" || item.id === "d")) {
        assert.equal(call.signal.aborted, true);
    }
    h.player.dispose();
});

test("단건 뒤의 선행 조건이 거절돼도 같은 재생 이벤트에서 재접수하지 않는다", async () => {
    // 준비: 긴 단건 선행 요청이 등록된 상태로 마지막 문장을 재생한다.
    const h = confirmedGroups(true, true);
    h.queue[2].plainJa = "音".repeat(96);
    h.player.start(h.queue, "ja");
    h.clips.a.resolve({ ...h.head, batchSize: 2 });
    h.clips.b.resolve({ ...h.clip, cacheHit: true, durationSeconds: 5 });
    await flush();
    h.audios[0].onended();
    await flush();
    assert.equal(h.calls.at(-1).afterSegmentId, "c");

    // 실행: 서버가 아직 접수하지 않은 선행 요청만 거절한다.
    h.clips.d.reject(new Error("NOVEL_AUDIO_READ_AHEAD_UNAVAILABLE"));
    await flush();
    h.audios[1].ontimeupdate();
    h.audios[1].ontimeupdate();
    await flush();

    // 검증: 해당 요청을 자동으로 반복하지 않고 앞 문장은 계속 재생한다.
    assert.equal(h.calls.filter(call => call.id === "d").length, 1);
    assert.equal(h.states.at(-1).segmentId, "b");
    assert.equal(h.states.at(-1).status, "playing");
    h.player.dispose();
});
