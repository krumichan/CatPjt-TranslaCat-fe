import assert from "node:assert/strict";
import test from "node:test";

import { category, collection, position, remember, restore, voices } from "../../src/features/listening/shelf.ts";

// 실제 음원 대신 카탈로그의 판별 정보만 사용한다.
function sample(id, privateAudio) {
    const root = privateAudio ? "/api/listening/private/" : "/listening-assets/";
    const hash = (privateAudio ? "a" : "b").repeat(64);
    return { id, audio: root + id + "-" + hash + ".m4a", lines: [{}, {}] };
}

test("public excludes private tracks and admin prefers Fish without duplicates", () => {
    // 준비
    const standard = sample("radio-milk", false);
    const fish = sample("radio-milk", true);
    const long = sample("radio-podcast-90", true);

    // 실행
    const guest = collection([standard], [long, fish], false);
    const member = collection([standard], [long, fish], true);

    // 검증
    assert.deepEqual(guest, [standard]);
    assert.equal(voices(guest[0]), "Marin · Cedar");
    assert.deepEqual(member, [long, fish]);
    assert.equal(voices(member[0]), "Fish 1 · Fish 2");
    assert.equal(category(long), "podcast");
    assert.equal(category(sample("radio-podcast-91", true)), "radio");
});

test("resume and local marks cannot cross editions or restore invalid captions", () => {
    // 준비
    const fish = sample("radio-parcel", true);
    const standard = sample("radio-parcel", false);
    const saved = position(fish, 1, "saved");

    // 실행
    const history = remember([position(fish, 0)], position(fish, 1));
    const marks = remember([saved], position(fish, 1, "rewind"));

    // 검증
    assert.equal(history.length, 1);
    assert.deepEqual(restore(history, [standard]), []);
    assert.deepEqual(restore(history, [fish]), [{ episode: fish, line: 1 }]);
    assert.deepEqual(restore([position(fish, 9)], [fish]), []);
    assert.equal(restore(marks, [fish], "saved").length, 1);
    assert.equal(restore(remember(marks, saved), [fish], "rewind").length, 1);
    assert.equal(restore(remember(marks, saved), [fish], "saved").length, 0);
});
