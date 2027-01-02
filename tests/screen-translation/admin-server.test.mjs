import assert from "node:assert/strict";
import { test } from "node:test";

import { ServerTranslator } from "@/features/screen-translation/serverTranslator";

const selection = { server: "basic", name: "basic", scope: "area", login: "current-login" };

// 해제 응답이 늦는 경우 다음 모델이 기존 모델과 로드 잠금을 두고 경합하지 않게 한다.
test("admin model waits for release before switching and sends only the approved phrase", async () => {
    // 준비
    const release = Promise.withResolvers();
    const calls = [];
    const client = async (url, options, login) => {
        assert.equal(login, selection.login);
        assert.equal(options.method, "POST");
        assert.equal(options.cache, "no-store");
        assert.equal(options.referrerPolicy, "no-referrer");
        assert.equal(options.redirect, "error");
        const payload = JSON.parse(options.body);
        calls.push({ url, payload });
        if (url.endsWith("/unload")) {
            await release.promise;
            return new Response(null, { status: 204 });
        }
        if (url.endsWith("/load")) return Response.json({ body: { ...payload, generation: payload.model + "-id" } });
        return Response.json({ body: { requestId: payload.requestId, translatedText: "내일" } });
    };
    const first = new ServerTranslator(selection, client);
    const second = new ServerTranslator({ ...selection, server: "game" }, client);

    // 실행 중인 해제를 기다리는 동안은 새 요청이 없어야 한다.
    await first.load();
    const result = await first.run("明日", "ja");
    first.close();
    first.close();
    const loading = second.load();
    await Promise.resolve();
    assert.equal(calls.length, 3);
    release.resolve();
    await loading;
    second.close();

    // 검증
    const base = "/admin/screen-translation/";
    const { requestId } = calls[1].payload;
    assert.ok(requestId);
    assert.equal(result.answer, "내일");
    assert.deepEqual(calls, [
        { url: base + "load", payload: { model: "basic" } },
        { url: base + "translations", payload: { generation: "basic-id", requestId, sourceLanguage: "ja", text: "明日" } },
        { url: base + "unload", payload: { generation: "basic-id" } },
        { url: base + "load", payload: { model: "game" } },
        { url: base + "unload", payload: { generation: "game-id" } },
    ]);
});

// 거절·경합·교체는 구분하되 오류 응답 안의 문자열은 화면에 노출하지 않는다.
test("admin model distinguishes permission loss, busy and stale generations", async () => {
    // 준비
    for (const [status, errorCode, reason] of [
        [401, "", "serverDenied"], [403, "", "serverDenied"],
        [409, "MODEL_BUSY", "serverBusy"], [409, "MODEL_REPLACED", "serverChanged"],
        [503, "private detail", "serverFailed"],
    ]) {
        const client = async () => Response.json({ body: { errorCode } }, { status });
        const worker = new ServerTranslator(selection, client);

        // 실행 및 검증
        await assert.rejects(worker.load(), { message: reason });
        await assert.rejects(worker.run("내일", "ko"), { message: "serverChanged" });
        worker.close();
    }
});

// 취소를 지원하지 않는 응답 대역으로 기기 복귀 뒤 늦은 번역이 도착하는 순서를 재현한다.
test("admin model rejects unrelated replies and replies after switching back to the device", async () => {
    // 준비
    const late = Promise.withResolvers();
    const client = async (url, options) => {
        if (url.endsWith("/load")) return Response.json({ body: { model: "basic", generation: "id" } });
        if (url.endsWith("/unload")) return new Response(null, { status: 204 });
        const { text, requestId } = JSON.parse(options.body);
        if (text === "내일") await late.promise;
        return Response.json({ body: { requestId: text === "내일" ? requestId : "other", translatedText: "明日" } });
    };
    const worker = new ServerTranslator(selection, client);

    // 실행
    await worker.load();
    await assert.rejects(worker.run("오늘", "ko"), { message: "serverFailed" });
    const pending = worker.run("내일", "ko");
    worker.close();
    late.resolve();

    // 검증
    await assert.rejects(pending, { name: "AbortError" });
    await assert.rejects(worker.run("모레", "ko"), { name: "AbortError" });
});
