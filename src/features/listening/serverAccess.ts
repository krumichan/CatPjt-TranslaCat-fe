import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";

type Account = {
    user?: { role?: string; publicId?: string; accessTokenExpires?: number };
    accessToken?: string;
    loginSessionId?: string;
    error?: string;
};

const privateHeaders = {
    "Cache-Control": "private, no-store, max-age=0",
    "Cross-Origin-Resource-Policy": "same-origin",
    "X-Content-Type-Options": "nosniff",
    Vary: "Cookie",
};

/** 세션이 없거나 갱신에 실패한 경우 권한이 있는 파일의 존재도 노출하지 않는다. */
export function unavailable(status = 404) {
    return new Response(null, { status, headers: privateHeaders });
}

/** 단일 바이트 요청을 시작과 끝이 모두 포함되는 범위로 변환한다. */
export function byteRange(value: string | null, size: number): [number, number] | null {
    if (!value) return [0, size - 1];
    const found = /^bytes=(\d*)-(\d*)$/i.exec(value.trim());
    if (!found || (!found[1] && !found[2])) return null;

    // 끝에서부터 요청한 길이와 열린 끝을 파일 크기에 맞춘다.
    const length = Number(found[2]);
    const start = found[1] ? Number(found[1]) : Math.max(0, size - length);
    const end = found[1] && found[2] ? Math.min(length, size - 1) : size - 1;
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(length) || start > end) return null;
    return [start, end];
}

/** 관리자 세션의 액세스 토큰만 Core 인입으로 전달한다. URL이나 인증 값을 클라이언트에서 받지 않는다. */
export async function privateTrack(request: Request, file: string, session: Account,
    api: string | undefined, send: typeof fetch = fetch) {
    const user = session.user;
    if (user?.role !== "ADMIN" || !user.publicId || !session.loginSessionId || session.error
        || !session.accessToken || !user.accessTokenExpires || user.accessTokenExpires <= Date.now()) {
        return unavailable();
    }
    const json = file === "catalog.json";
    const track = /^radio-[a-z0-9-]{1,40}-([a-f0-9]{64})\.m4a$/.exec(file);
    if (!json && !track) return unavailable();
    if (!api?.startsWith("https://")) return unavailable(503);

    // 원본 인입이 동일한 로그인 권한을 독립적으로 검증하도록 한다. 다른 호스트로 전달하지 않는다.
    const url = api.replace(/\/+$/, "") + "/listening/private/" + file;
    const source = await send(url, {
        method: "GET",
        headers: { Authorization: "Bearer " + session.accessToken },
        signal: AbortSignal.any([request.signal, AbortSignal.timeout(12000)]),
        redirect: "error",
        cache: "no-store",
    });
    if (source.status !== 200) return unavailable();
    const size = Number(source.headers.get("content-length"));
    // 자막은 회차가 늘어나면 커지지만 개별 음원의 기존 상한은 그대로 유지한다.
    const limit = json ? 9_000_000 : 4_000_000;
    if (size > limit) return unavailable(502);
    const bytes = new Uint8Array(await source.arrayBuffer());
    if (!bytes.length || bytes.length > limit) return unavailable(502);

    // 내부 서버의 오류 문서나 잘못된 회차를 그대로 중계하지 않는다.
    const head = request.method === "HEAD";
    if (json) {
        const data = JSON.parse(new TextDecoder().decode(bytes));
        if (data?.edition !== "fish" || !Array.isArray(data.episodes)) return unavailable(502);
        // 브라우저가 명시한 경우에만 압축 파일로 제공해 중간 프록시의 자동 해제를 피한다.
        const compressed = request.headers.get("accept") === "application/gzip";
        const body = compressed ? new Uint8Array(gzipSync(bytes)) : bytes;
        if (body.byteLength > 4_000_000) return unavailable(502);
        return new Response(head ? null : body, {
            headers: {
                ...privateHeaders,
                Vary: "Cookie, Accept",
                "Content-Type": compressed ? "application/gzip" : "application/json",
                "Content-Length": String(body.byteLength),
            },
        });
    }
    if (createHash("sha256").update(bytes).digest("hex") !== track?.[1]) return unavailable(502);

    // 탐색과 메타데이터 요청도 세션 검사를 마친 후에만 응답한다.
    const headers = new Headers(privateHeaders);
    headers.set("Accept-Ranges", "bytes");
    headers.set("Content-Type", "audio/mp4");
    const range = request.headers.get("range");
    const span = byteRange(range, bytes.length);
    if (!span) {
        headers.set("Content-Range", "bytes */" + bytes.length);
        return new Response(null, { status: 416, headers });
    }
    const [start, end] = span;
    headers.set("Content-Length", String(end - start + 1));
    if (range) headers.set("Content-Range", "bytes " + start + "-" + end + "/" + bytes.length);
    return new Response(head ? null : bytes.slice(start, end + 1), { status: range ? 206 : 200, headers });
}
