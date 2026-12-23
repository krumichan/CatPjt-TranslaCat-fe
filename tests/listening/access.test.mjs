import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";

import { decodeCatalog } from "../../src/features/listening/broadcast.ts";
import { privateTrack } from "../../src/features/listening/serverAccess.ts";

const data = new TextEncoder().encode("0123456789");
const file = "radio-sample-" + createHash("sha256").update(data).digest("hex") + ".m4a";
const api = "https://origin.invalid/api/v1";
const session = {
    user: { role: "ADMIN", publicId: "tester", accessTokenExpires: Date.now() + 60000 },
    accessToken: "test-token", loginSessionId: "test-session",
};

// 권한과 세션 상태를 검사한 뒤에만 보호된 주소를 조회해야 한다.
test("private media checks sessions for catalog, playback, HEAD and ranges", async () => {
    const denied = [{}, { ...session, user: { ...session.user, role: "USER" } },
        { ...session, error: "unavailable" }, { ...session, user: { ...session.user, accessTokenExpires: 1 } }];
    let calls = 0;

    for (const account of denied) {
        for (const method of ["GET", "HEAD"]) {
            const request = new Request("https://app.invalid", { method, headers: { Range: "bytes=0-3" } });
            for (const path of ["catalog.json", file]) {
                const response = await privateTrack(request, path, account, api, () => { calls++; });
                assert.equal(response.status, 404);
                assert.equal(response.headers.get("cache-control").includes("no-store"), true);
                assert.equal(await response.text(), "");
            }
        }
    }
    assert.equal(calls, 0);
});

// 인증된 요청에서는 브라우저가 사용하는 단일 범위와 길이 요청을 지원한다.
test("admin receives one authenticated track with correct range semantics", async () => {
    const send = async (url, options) => {
        assert.equal(url, api + "/listening/private/" + file);
        assert.equal(options.headers.Authorization, "Bearer test-token");
        assert.equal(options.redirect, "error");
        assert.equal(options.cache, "no-store");
        return new Response(data);
    };

    for (const [range, status, expected] of [
        ["bytes=1-3", 206, "123"], ["bytes=-2", 206, "89"], ["bytes=8-", 206, "89"],
        ["bytes=9-22", 206, "9"], ["bytes=12-", 416, ""], ["bytes=3-1", 416, ""],
        ["bytes=2-4,7-9", 416, ""], ["bytes=-0", 416, ""],
    ]) {
        const request = new Request("https://app.invalid", { headers: { Range: range } });
        const response = await privateTrack(request, file, session, api, send);
        assert.equal(response.status, status);
        assert.equal(await response.text(), expected);
    }
    const request = new Request("https://app.invalid", { method: "HEAD" });
    const head = await privateTrack(request, file, session, api, send);
    assert.equal(head.headers.get("content-length"), "10");
    assert.equal(head.headers.get("content-type"), "audio/mp4");
    assert.equal(await head.text(), "");
});

// 권한 거절, 잘못된 파일, 원본 서버 오류를 성공한 음원으로 중계하지 않는다.
test("closed origin, wrong hashes and unknown assets are not served", async () => {
    const request = new Request("https://app.invalid");
    const miss = await privateTrack(request, "../bad", session, api, () => assert.fail());
    const corrupt = await privateTrack(request, file, session, api, async () => new Response("bad"));
    const refused = await privateTrack(request, file, session, api, async () => new Response(null, { status: 403 }));

    assert.equal(miss.status, 404);
    assert.equal(corrupt.status, 502);
    assert.equal(refused.status, 404);
});

// 음성별 시간표와 주소가 섞이지 않고 예상된 이름만 허용되는지 검증한다.
test("the two editions keep their own media and timings", () => {
    const item = {
        id: "radio-sample", title: "테스트", level: "N3", jaTitle: "テスト", durationMs: 2000, file,
        lines: [{ startMs: 20, endMs: 1750, speaker: "美奈", ja: "はい", ko: "네", reading: "はい" }],
    };
    const fish = { edition: "fish", episodes: [item] };

    assert.equal(decodeCatalog(fish, "fish")[0].audio, "/api/listening/private/" + file);
    assert.equal(decodeCatalog({ ...fish, edition: "standard" }, "standard")[0].audio, "/listening-assets/" + file);
    assert.throws(() => decodeCatalog(fish, "standard"));
    assert.throws(() => decodeCatalog({ ...fish, episodes: [{ ...item, file: "https://other.invalid" }] }, "fish"));
    assert.throws(() => decodeCatalog({ ...fish, episodes: [{ ...item, durationMs: 1000 }] }, "fish"));
});

// 90편 규모의 자막은 관리자 권한과 응답 상한을 함께 지켜야 한다.
test("large protected catalog is delivered compressed only to an authorized client", async () => {
    // 준비
    const json = JSON.stringify({ edition: "fish", episodes: [{ title: "聴".repeat(1_600_000) }] });
    const send = async () => new Response(json);
    const url = "https://example.invalid/catalog.json";
    const request = new Request(url, { headers: { Accept: "application/gzip" } });

    // 실행
    const accepted = await privateTrack(request, "catalog.json", session, api, send);
    const blocked = await privateTrack(request, "catalog.json", {}, api, send);
    const uncompressed = await privateTrack(new Request(url), "catalog.json", session, api, send);

    // 검증
    assert.equal(blocked.status, 404);
    assert.equal(uncompressed.status, 502);
    assert.equal(accepted.status, 200);
    assert.equal(accepted.headers.get("content-type"), "application/gzip");
    assert.match(accepted.headers.get("cache-control"), /no-store/);
    assert.ok(Number(accepted.headers.get("content-length")) < 4_000_000);
    const decoded = accepted.body.pipeThrough(new DecompressionStream("gzip"));
    assert.equal(await new Response(decoded).text(), json);
});
