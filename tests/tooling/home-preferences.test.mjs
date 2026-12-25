import assert from "node:assert/strict";
import test from "node:test";
import { artwork, decodeHome, resumableListening, shortcuts, swapShortcuts } from "../../src/components/service-select/homeModel.ts";
import { catScene } from "../../src/components/service-select/mascots.ts";

test("홈과 메뉴가 모든 서비스의 고양이를 공유한다", () => {
    // 바로가기에 없는 메뉴도 순서 설정에 추가하지 않고 같은 그림을 찾는다.
    const menu = ["home", "chat", "friendsTab", "boards", "support"];
    const scenes = menu.map((id) => catScene(`tc-${artwork[id]}`));

    assert.deepEqual(scenes, ["home", "chat", "friends", "board", "support"]);
    assert.equal(menu.some((id) => shortcuts.includes(id)), false);
    for (const key of shortcuts) {
        assert.ok(catScene(`tc-${artwork[key]}`), key);
    }
    assert.equal(catScene(`tc-${artwork.wordbook}`), "wordbook");
    assert.equal(catScene("tm-cards"), "wordbook");
    assert.equal(catScene("tc-book"), "novel");
    assert.equal(catScene("tm-pals"), "friends");
    assert.equal(catScene("tm-post"), "board");
    assert.equal(catScene("tm-help"), "support");
    assert.equal(catScene("tm-admin"), "support");
});

test("손상된 설정이나 이전 버전의 목록은 알려진 항목으로 복원한다", () => {
    // 준비
    const stored = JSON.stringify({ mode: "translate", order: ["voice", "voice", "https://example.org"] });

    // 실행
    const prefs = decodeHome(stored);

    // 검증
    assert.equal(decodeHome("{").mode, "resume");
    assert.deepEqual(prefs.order, ["voice", ...shortcuts.filter((id) => id !== "voice")]);
    assert.deepEqual(swapShortcuts(prefs.order, "voice", "cameraTranslation"), [...shortcuts]);
});

test("만료·완료된 세션과 남은 문제가 없는 세션은 이어하지 않는다", () => {
    // 준비
    const now = Date.parse("2026-12-01T09:00:00Z");
    const session = {
        status: "IN_PROGRESS", sessionId: 123, completedItemCount: 3,
        resumableUntil: "2026-12-01T09:30:00Z",
    };

    // 실행
    const result = (patch) => resumableListening({ active: true, session: { ...session, ...patch } }, now);

    // 검증
    assert.equal(result({}).left, null);
    assert.equal(result({ targetItemCount: 7 }).left, 4);
    assert.equal(result({}).href, "/language-learning/listening/session/123");
    assert.equal(result({ targetItemCount: 3 }), null);
    assert.equal(result({ resumableUntil: new Date(now).toISOString() }), null);
    assert.equal(result({ status: "COMPLETED" }), null);
    assert.equal(result({ sessionId: -1 }), null);
});

test("home mascot selection is independent of shortcut order and ignores unknown styles", () => {
    const prefs = decodeHome(JSON.stringify({ mascot: "ink", mode: "translate", order: ["platform"] }));

    assert.equal(prefs.mascot, "ink");
    assert.equal(prefs.mode, "translate");
    assert.equal(prefs.order[0], "platform");
    assert.equal(decodeHome('{"mascot":"other"}').mascot, "white");
    assert.equal(decodeHome(null).mascot, "white");
});
