import assert from "node:assert/strict";
import test from "node:test";
import { NovelPlayback } from "../../src/features/novel/playback.ts";

const flush = () => new Promise(resolve => setImmediate(resolve));

/** 실제 길이와 공유 Qwen 정책이 있는 응답으로 앞쪽 조각의 준비 순서를 재현한다. */
function setup(responses = {}) {
    const queue = Array.from("abcdefghij", id => ({ id, plainJa: `${id}。` }));
    const clip = {
        blob: new Blob(["opus"], { type: "audio/ogg" }),
        partCount: 1,
        durationSeconds: 7,
        audioPolicyVersion: "qwen-prepared-01-v1|qwen3-tts-0.6b-base-int4",
    };
    const calls = [];
    const audios = [];
    const states = [];
    let nowMs = 0;
    const player = new NovelPlayback({
        fetchAudio: (id, _language, _part, signal) => {
            calls.push({ id, signal });
            return responses[id]?.promise ?? Promise.resolve(clip);
        },
        createAudio: () => {
            const audio = {
                duration: clip.durationSeconds,
                currentTime: 0,
                play: async () => audio.onplaying?.(),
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
    return { player, queue, clip, calls, audios, states, elapse: ms => { nowMs += ms; } };
}

test("Qwen starts after its initial buffer and replenishes by available playback time", async () => {
    // 준비: 세 번째 조각이 도착하기 전에는 목표 분량에 미치지 않는다.
    const third = Promise.withResolvers();
    const h = setup({ c: third });
    h.player.start(h.queue, "ja");
    await flush();
    assert.equal(h.audios.length, 0);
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

test("pausing during the Qwen startup buffer cancels preparation without opening media", async () => {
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
    assert.equal(h.audios.length, 0);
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
        assert.equal(h.audios.length, 0);

        h.elapse(warmFetchMs);
        second.resolve({ ...h.clip, cacheHit: false, durationSeconds: 3.54 });
        await flush();

        // 생성이 빠를 때는 두 조각으로 재생하고, 느리면 다음 조각이 올 때까지 기다린다.
        assert.equal(h.audios.length > 0, playsAfterSecond);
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

test("closing the Qwen window cancels the unused first part without preparing more", async () => {
    // 첫 조각이 합성 중일 때 창을 닫는다.
    const first = Promise.withResolvers();
    const h = setup({ a: first });
    h.player.prepareFirst(h.queue[0], "ja");
    h.player.stop();
    first.resolve(h.clip);
    await flush();

    assert.deepEqual(h.calls.map(call => call.id), ["a"]);
    assert.equal(h.calls[0].signal.aborted, true);
    assert.equal(h.audios.length, 0);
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
