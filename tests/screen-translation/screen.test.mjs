import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

import { groupLines, hasGpuWork, LocalWorker, phraseKey, regionFrom, splitText } from "@/features/screen-translation/engine";
import { defaults, parsePreferences, translationTarget } from "@/features/screen-translation/model";
import { verifyBlock } from "../../public/workers/screen/v1/download.mjs";
import { chooseReading } from "../../public/workers/screen/v1/language.mjs";
import { requestFor } from "../../public/workers/screen/v1/metrics.js";
import { APP_NAVIGATION_SECTIONS } from "@/components/navigation/app/appNavigationConfig";

// 네 모드의 메뉴, 홈 설명, 설정 카드에 필요한 문구가 있는지 검사한다.
test("the protected screen service is discoverable in every locale", async () => {
    // 준비
    const entries = APP_NAVIGATION_SECTIONS.flatMap(section =>
        section.items.filter(item => item.key === "screenTranslation")
            .map(item => ({ section: section.key, href: item.href })));

    // 실행·검증
    assert.deepEqual(entries, [{ section: "translations", href: "/screen-translation" }]);
    for (const locale of ["ko", "en", "ja", "learning"]) {
        const messages = await Promise.all(["navigation", "serviceSelect", "settings"].map(async name =>
            JSON.parse(await readFile(new URL(`../../messages/${locale}/${name}.json`, import.meta.url), "utf8"))));
        assert.ok(messages[0].Navigation.screenTranslation);
        assert.ok(messages[0].Navigation.hints.screenTranslation);
        assert.ok(messages[1].ServiceSelect.screenTranslationDesc);
        assert.ok(messages[2].Settings.screenTranslation.description);
    }
});

// 저장소에서 화면 문구가 복원되거나 잘못된 모드가 선택되지 않아야 한다.
test("preferences exclude captured material and clamp invalid input", () => {
    // 준비
    const invalid = { model: "unknown", fontSize: 130, device: "remote", transcript: "secret" };

    // 실행
    const result = parsePreferences(invalid);

    // 검증
    assert.deepEqual(result, { ...defaults, fontSize: 48 });
    assert.equal(parsePreferences({ device: "cpu" }).device, "cpu");
});

// 영역 순서와 중복 제거를 검사한다.
test("reverse drag is bounded and duplicate dialogue stays in its zone", () => {
    // 준비
    const line = { language: "ja", x: 1, y: 4, h: 5, cx: 0.1, cy: 0.9, text: "今日も頑張ろう。" };

    // 실행
    const box = regionFrom([1.5, 0.75], [0.25, -1]);
    const lines = groupLines([line, line], true);

    // 검증
    assert.deepEqual(box, { x: 0.25, y: 0, w: 0.75, h: 0.75 });
    assert.deepEqual(lines, [{ text: line.text, zone: "focus", language: "ja" }]);
    assert.equal(groupLines([line], false)[0].zone, "chat");
});

// 서로게이트 쌍과 문장 종결 부호가 보존되어야 한다.
test("long tooltips are translated without dropping text", () => {
    const text = "準備完了！" + "𠮷野".repeat(500);
    const parts = splitText(text);
    assert.equal(parts.join(""), text);
    assert.ok(parts.every(chunk => Array.from(chunk).length <= 360));
});

// 실제 하드웨어 작업이 없는 호출을 제외한다.
test("GPU label requires compute and submission on hardware", () => {
    const state = { mode: "gpu", adapter: { vendor: "nvidia" }, layers: "33/33", calls: 4, passes: 21 };

    assert.ok(hasGpuWork(state));
    for (const change of [{ mode: "cpu" }, { calls: 0 }, { passes: 0 }, { layers: "0/33" },
        { adapter: { description: "SwiftShader" } }, { adapter: { vendor: "nvidia", fallback: true } }]) {
        assert.equal(hasGpuWork({ ...state, ...change }), false);
    }
});

// 세션 종료 시 대기 중인 모든 추론을 취소하고 워커를 중복 종료하지 않는다.
test("closing a worker discards late answers and cancels pending jobs", async t => {
    let killed = 0;
    const previous = globalThis.Worker;
    globalThis.Worker = class {
        postMessage() {}
        terminate() { killed++; }
    };
    t.after(() => { globalThis.Worker = previous; });

    const worker = new LocalWorker("translator");
    const pending = Promise.allSettled([worker.call("load"), worker.call("run")]);
    worker.close();
    worker.close();

    assert.deepEqual((await pending).map(result => result.status), ["rejected", "rejected"]);
    assert.equal(killed, 1);
    await assert.rejects(worker.call("run"));
});

// 모델별 전체 길이와 분할 해시의 개수 및 한 블록의 손상 감지를 확인한다.
test("the model index covers the exact weights and rejects altered blocks", async () => {
    const source = new TextEncoder().encode("KanaView");
    const hash = createHash("sha256").update(source).digest("base64");
    const index = JSON.parse(await readFile(new URL("../../src/features/screen-translation/digests.json", import.meta.url)));
    const { models } = await import("@/features/screen-translation/storage");

    await verifyBlock(source, hash);
    source[0] ^= 1;

    await assert.rejects(verifyBlock(source, hash), /invalid/);
    for (const model of models) {
        assert.equal(index[model.id].length, Math.ceil(model.bytes / (32 * 1024 * 1024)));
    }
});

// 기존 설정에는 언어 항목이 없어도 자동 양방향 번역으로 시작한다.
test("automatic defaults and a fixed output language survive preference restoration", () => {
    // 준비·실행
    const old = parsePreferences({ fontSize: 28 });
    const saved = parsePreferences({ sourceLanguage: "auto", targetLanguage: "ko" });

    // 검증
    assert.equal(old.sourceLanguage, "auto");
    assert.equal(translationTarget("ja", old.targetLanguage), "ko");
    assert.equal(translationTarget("ko", old.targetLanguage), "ja");
    assert.equal(translationTarget("ko", saved.targetLanguage), null);
    assert.equal(translationTarget("ja", "ja"), null);
    assert.equal(parsePreferences({ sourceLanguage: "ko" }).sourceLanguage, "ko");
    assert.equal(parsePreferences({ sourceLanguage: "bad" }).sourceLanguage, "auto");
});

// 언어 판정에는 두 인식기의 확률과 해당 문자가 실제로 있는지를 함께 사용한다.
test("line-level recognition handles Hangul, kana, kanji-only labels and neutral HUDs", () => {
    const ja = { text: "冒険開始", score: 0.98 };
    const ko = { text: "모험 시작", score: 0.97 };

    assert.equal(chooseReading({ ja, ko: { ...ko, score: 0.62 } }, true).language, "ja");
    assert.equal(chooseReading({ ja: { ...ja, score: 0.77 }, ko }, true).language, "ko");
    assert.equal(chooseReading({ ko }, false).text, "모험 시작");
    assert.equal(chooseReading({ ja: { text: "おはよう", score: 0.94 } }, true).language, "ja");
    assert.equal(chooseReading({ ja: { text: "HP 100 / 100", score: 1 } }, true), null);
    assert.equal(chooseReading({ ko: { text: "국", score: 0.2 } }, false), null);
});

// 서로 다른 언어의 줄이 하나로 합쳐지거나 같은 캐시를 공유하지 않는다.
test("mixed dialogue keeps its language boundaries and Korean word spaces", () => {
    const line = { language: "ko", x: 5, y: 0, h: 20, text: "아침에 마을 앞에서 기다리고" };
    const lines = groupLines([line, { ...line, y: 22, text: "있을게요." },
        { ...line, y: 44, language: "ja", text: "おはよう。" }], true);

    assert.deepEqual(lines.map(item => item.language), ["ko", "ja"]);
    assert.equal(lines[0].text, "아침에 마을 앞에서 기다리고 있을게요.");
    assert.notEqual(phraseKey(line), phraseKey({ ...line, language: "ja" }));
});

// Anyder와 Hy-MT의 실제 출력 언어 규약이 양쪽으로 전환되어야 한다.
test("all three local engines use the selected direction and avoid Korean tone on Japanese output", () => {
    for (const id of ["basic", "game", "quality"]) {
        const forward = requestFor(id, { text: "おはよう", language: "ja" });
        const reverse = requestFor(id, { text: "안녕하세요", language: "ko", tone: "해요체" });

        if (id === "game") {
            assert.ok(forward.prompt.endsWith("Japanese: おはよう\nKorean:"));
            assert.ok(reverse.prompt.endsWith("Korean: 안녕하세요\nJapanese:"));
            assert.ok(!reverse.prompt.includes("해요체"));
        } else {
            assert.match(forward.messages[0].content, /into Korean/);
            assert.match(reverse.messages[0].content, /into Japanese/);
            assert.ok(!reverse.messages[0].content.includes("해요체"));
        }
    }
    assert.throws(() => requestFor("basic", { language: "bad", text: "test" }));
});
