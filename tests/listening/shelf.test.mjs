import assert from "node:assert/strict";
import test from "node:test";

import { availableLevels, byLevel, category, collection, position, remember, restore, voices } from "../../src/features/listening/shelf.ts";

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

test("podcasts and shorts expose only their own levels and keep queue order", () => {
    // 준비: 같은 레벨이 두 형식에 있고 다른 레벨이 두 장편 사이에 끼어 있다.
    const catalog = [
        { ...sample("radio-podcast-01", true), level: "N3" },
        { ...sample("radio-podcast-31", true), level: "N2" },
        { ...sample("radio-20261223", true), level: "N3" },
        { ...sample("radio-20261224", true), level: "N4" },
        { ...sample("radio-podcast-02", true), level: "N3" },
    ];

    // 실행
    const long = byLevel(catalog, "podcast", "N3");
    const shorts = byLevel(catalog, "listeningShorts", "N3");

    // 검증
    assert.deepEqual(availableLevels(catalog, "podcast"), ["N3", "N2"]);
    assert.deepEqual(availableLevels(catalog, "listeningShorts"), ["N4", "N3"]);
    assert.deepEqual(availableLevels(catalog, "history"), []);
    assert.deepEqual(long, [catalog[0], catalog[4]]);
    assert.deepEqual(shorts, [catalog[2]]);
    assert.deepEqual(byLevel(catalog, "listeningShorts", ""), catalog.slice(2, 4));
});

test("an episode bookmark is independent of line zero and the other voice edition", () => {
    // 준비
    const fish = sample("radio-milk", true);
    const other = sample("radio-milk", false);
    const bookmark = position(fish, 0, "episode");
    const line = position(fish, 0, "saved");

    // 실행
    const both = remember([line], bookmark);
    const removed = remember(both, bookmark);

    // 검증
    assert.deepEqual(restore(both, [fish, other], "episode"), [{ episode: fish, line: 0, whole: true }]);
    assert.deepEqual(restore(both, [other], "episode"), []);
    assert.deepEqual(restore(removed, [fish], "saved"), [{ episode: fish, line: 0 }]);
    assert.deepEqual(restore(removed, [fish], "episode"), []);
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
