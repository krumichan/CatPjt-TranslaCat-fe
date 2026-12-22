import assert from "node:assert/strict";
import test from "node:test";
import { createReferencePlayback } from "../../src/features/language-learning/listening/referencePlayback.ts";

// 음성 합성이나 오디오 장치 없이 브라우저의 play 성공·거절 시점을 재현한다.
function player(fetchAudio = async () => new Blob(["sample"])) {
  const playback = createReferencePlayback(fetchAudio);
  const close = playback.activate();
  const starts = [];
  const failures = [];
  const audio = {
    src: "", ended: false, currentTime: 0, pause() {},
    async play() { this.ended = false; },
  };
  const play = slow => playback.play(audio, slow, event => starts.push(event), () => failures.push(true));
  return { playback, close, audio, starts, failures, play };
}

// 느린 듣기가 브라우저에서 거절되면 점수 계산에 쓰이는 이벤트도 전혀 발행하지 않는다.
test("listening: 거절된 느린 재생과 중복 클릭은 집계하지 않는다", async (context) => {
  const track = player();
  context.after(track.close);
  track.audio.play = async () => { throw new Error("NotAllowedError"); };

  // 다운로드를 공유하더라도 두 번째 호출이 독립 재생이 되면 안 된다.
  const result = await Promise.all([track.play(true), track.play(true)]);

  assert.deepEqual(result, [false, false]);
  assert.deepEqual(track.starts, []);
  assert.equal(track.failures.length, 1);
});

// 일시 정지한 음원은 원래 위치를 보존하고, 끝까지 들은 후의 재생만 처음으로 되돌린다.
test("listening: 이어 듣기와 끝난 뒤 다시 듣기를 구분한다", async (context) => {
  const track = player();
  context.after(track.close);

  await track.play(true);
  track.audio.currentTime = 3.5;
  track.audio.pause();
  await track.play(true);
  assert.equal(track.audio.currentTime, 3.5);
  track.audio.ended = true;
  await track.play(true);

  assert.equal(track.audio.currentTime, 0);
  assert.deepEqual(track.starts.map(({ resumed }) => resumed), [false, true, false]);
  assert.equal(track.starts.filter(start => !start.resumed).length, 2);
});

// 사용자가 다음 문항으로 넘어간 뒤 A의 늦은 응답이 와도 B의 재생과 점수만 남는다.
test("listening: 문항 전환 시 다운로드를 중단하고 늦은 음원을 폐기한다", async (context) => {
  let signal;
  let finish;
  const a = player(value => {
    signal = value;
    return new Promise(resolve => { finish = resolve; });
  });
  const b = player();
  context.after(a.close);
  context.after(b.close);

  const pending = a.play(true);
  await Promise.resolve();
  a.playback.cancel();
  await b.play(false);
  finish(new Blob(["late"]));

  assert.equal(signal.aborted, true);
  assert.equal(await pending, false);
  assert.equal(a.audio.src, "");
  assert.deepEqual(a.starts, []);
  assert.deepEqual(a.failures, []);
  assert.deepEqual(b.starts, [{ rate: 1, resumed: false }]);
});

// 다운로드가 완료됐어도 장치 시작 전에 문항이 바뀌면 기록을 남기지 않는다.
test("listening: 정리한 문항의 play 완료 신호를 무시한다", async () => {
  const track = player();
  let started;
  let resolvePlay;
  const waiting = new Promise(resolve => { started = resolve; });
  track.audio.play = () => new Promise(resolve => { resolvePlay = resolve; started(); });

  const pending = track.play(true);
  await waiting;
  track.close();
  resolvePlay();

  assert.equal(await pending, false);
  assert.deepEqual(track.starts, []);
  assert.deepEqual(track.failures, []);
});
