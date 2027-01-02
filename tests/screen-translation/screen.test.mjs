import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

import { groupLines, hasGpuWork, LocalWorker, regionFrom, splitText } from "@/features/screen-translation/engine";
import { defaults, parsePreferences } from "@/features/screen-translation/model";
import { verifyBlock } from "@/features/screen-translation/storage";
import { APP_NAVIGATION_SECTIONS } from "@/components/navigation/app/appNavigationConfig";

// 네 모드의 메뉴, 홈 설명, 설정 카드에 필요한 문구가 있는지 검사한다.
test("the protected screen service is discoverable in every locale", async () => {
    // 준비
    const services = APP_NAVIGATION_SECTIONS.find(section => section.key === "services");
    const entry = services.items.filter(item => item.key === "screenTranslation");

    // 실행·검증
    assert.equal(entry.length, 1);
    assert.equal(entry[0].href, "/screen-translation");
    for (const locale of ["ko", "en", "ja", "learning"]) {
        const messages = await Promise.all(["navigation", "serviceSelect", "settings"].map(async name =>
            JSON.parse(await readFile(new URL(`../../messages/${locale}/${name}.json`, import.meta.url), "utf8"))));
        assert.ok(messages[0].Navigation.screenTranslation);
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
    const line = { x: 1, y: 4, h: 5, cx: 0.1, cy: 0.9, text: "今日も頑張ろう。" };

    // 실행
    const box = regionFrom([1.5, 0.75], [0.25, -1]);
    const lines = groupLines([line, line], true);

    // 검증
    assert.deepEqual(box, { x: 0.25, y: 0, w: 0.75, h: 0.75 });
    assert.deepEqual(lines, [{ text: line.text, zone: "focus" }]);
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
