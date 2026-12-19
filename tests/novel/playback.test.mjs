import assert from "node:assert/strict";
import test from "node:test";
import { NovelPlayback } from "../../src/features/novel/playback.ts";

function harness(fetchAudio) {
  const audios = [], states = [], revoked = [];
  const player = new NovelPlayback({
    fetchAudio, now: () => 1, createUrl: () => `blob:${audios.length}`, revokeUrl: url => revoked.push(url), onChange: state => states.push(state), createAudio: () => {
      const audio = { play: async () => { audio.onplaying?.(); }, pause: () => audio.onpause?.(), load() { }, removeAttribute() { } };
      audios.push(audio);
      return audio;
    }
  });
  return { player, audios, states, revoked };
}
const part = { blob: new Blob(["wav"]), partCount: 1 };
const flush = () => new Promise(resolve => setImmediate(resolve));

test("종료가 확인된 원문 합성만 명시적으로 다시 시도하고 다음 문장의 키를 유지한다", async () => {
  // 준비. 같은 시도 번호를 재사용하면 서버는 저장한 실패 상태를 계속 반환한다.
  for (const code of ["NOVEL_SHARED_TTS_JOB_TERMINAL", "NOVEL_SHARED_TTS_DEADLINE"]) {
    const calls = [];
    const h = harness(async (id, language, index, signal, buffer, after, attempt) => {
      calls.push([id, attempt ?? 0]);
      if (id === "a" && !attempt) throw new Error(code);
      return part;
    });

    // 첫 실패 때는 자동으로 재합성하지 않고 버튼을 두 번 눌러도 새 시도는 한 번만 보낸다.
    h.player.start([{ id: "a" }, { id: "b" }], "ja");
    await flush();
    assert.equal(h.states.at(-1).error, code);
    assert.deepEqual(calls, [["a", 0]]);
    h.player.retry();
    h.player.retry();
    await flush();

    // 성공 후 다음 문장은 기존의 최초 요청과 합쳐질 수 있어야 한다.
    assert.equal(h.states.at(-1).status, "playing");
    assert.deepEqual(calls, [["a", 0], ["a", 1], ["b", 0]]);
    h.player.dispose();
  }
});

test("응답 불명이나 저장소 장애 시 이미 접수한 유료 시도의 키를 바꾸지 않는다", async () => {
  // 준비. 확정 실패 뒤 첫 재시도에서 전송 오류, 그 뒤 일반 503을 재현한다.
  const attempts = [];
  const failures = ["NOVEL_SHARED_TTS_JOB_TERMINAL", "offline", "NOVEL_HTTP_503"];
  const h = harness(async (id, lang, index, signal, buffer, after, attempt) => {
    attempts.push(attempt ?? 0);
    if (failures.length) throw new Error(failures.shift());
    return part;
  });

  // 각 실패 이후 사용자의 명시적 재시도를 실행한다.
  h.player.start([{ id: "a" }], "ja");
  for (let i = 0; i < 3; i++) {
    await flush();
    h.player.retry();
  }
  await flush();

  // 최초의 확정 실패만 번호를 바꾸며 네트워크가 회복되면 같은 시도를 재사용한다.
  assert.deepEqual(attempts, [0, 1, 1, 1]);
  assert.equal(h.states.at(-1).status, "playing");
  h.player.dispose();
});

test("late cancelled audio cannot replace a new single-sentence queue", async () => {
  // 준비
  let release;
  const h = harness(id => id === "a" ? new Promise(resolve => { release = resolve; }) : Promise.resolve(part));
  // 실행
  h.player.start([{ id: "a" }, { id: "b" }], "ko");
  h.player.start([{ id: "b" }], "ko");
  await flush();
  release(part);
  await flush();
  // 검증
  assert.equal(h.audios.length, 1);
  assert.equal(h.states.at(-1).segmentId, "b");
  h.audios[0].onended();
  await flush();
  assert.equal(h.states.at(-1).status, "ended");
  assert.equal(h.revoked.length, 1);
});

test("actual playback events, pause/resume, multipart ordering and cleanup", async () => {
  // 준비
  const calls = [];
  const h = harness(async (id, language, index) => { calls.push([id, index]); return { ...part, partCount: id === "a" ? 2 : 1 }; });
  // 실행
  h.player.start([{ id: "a" }, { id: "b" }], "ja");
  await flush();
  h.player.pause();
  assert.equal(h.states.at(-1).status, "paused");
  await h.player.resume();
  h.player.setRate(1.5);
  assert.equal(h.audios[0].playbackRate, 1.5);
  h.audios[0].onended();
  await flush();
  h.audios[1].onended();
  await flush();
  h.player.stop();
  // 검증
  assert.deepEqual(calls, [["a", 0], ["a", 1], ["b", 0]]);
  assert.equal(h.revoked.length, 3);
  assert.equal(h.audios[2].onended, null);
});

test("network failure waits for manual retry without an onended loop", async () => {
  // 준비
  let calls = 0;
  const h = harness(async () => { calls++; throw new Error("offline"); });
  // 실행
  h.player.start([{ id: "a" }], "ko");
  await flush();
  // 검증
  assert.equal(calls, 1);
  assert.equal(h.states.at(-1).status, "error");
  h.player.retry();
  await flush();
  assert.equal(calls, 2);
});
