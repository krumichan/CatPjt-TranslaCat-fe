import type { Episode, Line } from "./model";

export type Edition = "standard" | "fish";
export type Broadcast = Episode & { durationMs: number; jaTitle: string; audio: string };

/** 카탈로그에 임의 URL을 허용하지 않고 확정된 공개 경로와 관리자 경로를 구분한다. */
export function mediaRoot(edition: Edition) {
    return edition === "fish" ? "/api/listening/private/" : "/listening-assets/";
}

/** 권한이 바뀌거나 한 음성판의 시각표가 누락되면 이전 버전과 섞지 않는다. */
export function decodeCatalog(raw: unknown, edition: Edition): Broadcast[] {
    const data = raw as { edition?: string; episodes?: (Broadcast & { file: string })[] };
    if (data?.edition !== edition || !Array.isArray(data.episodes) || !data.episodes.length) {
        throw new Error("Invalid edition");
    }

    // 파일 이름과 회차 식별자가 일치하고, 각 대사가 해당 음원 안에 들어오는지 검사한다.
    const seen = new Set<string>();
    return data.episodes.map((episode) => {
        const { id, title, jaTitle, level, durationMs, lines, file } = episode;
        if (!/^radio-[a-z0-9-]{1,40}$/.test(id) || seen.has(id) || !file.startsWith(id + "-")
            || !/^radio-[a-z0-9-]{1,40}-[a-f0-9]{64}\.m4a$/.test(file)
            || !title || !level || !jaTitle || !Number.isInteger(durationMs)
            || !Array.isArray(lines) || !lines.length) {
            throw new Error("Invalid broadcast");
        }
        seen.add(id);
        let end = 0;
        lines.forEach((row: Line) => {
            if (!Number.isInteger(row.startMs) || !Number.isInteger(row.endMs)
                || row.startMs < end || row.startMs >= row.endMs || row.endMs > durationMs
                || !row.ja || !row.ko || !row.reading || !row.speaker) {
                throw new Error("Invalid captions");
            }
            end = row.endMs;
        });
        return { id, title, jaTitle, level, durationMs, lines, audio: mediaRoot(edition) + file, kind: "radio" };
    });
}

/** 관리자 음원과 자막은 세션 검증을 거치고, 공개판에는 인증 정보를 보내지 않는다. */
export async function loadBroadcasts(edition: Edition, signal: AbortSignal) {
    const gzip = edition === "fish" && typeof DecompressionStream !== "undefined";
    const response = await fetch(mediaRoot(edition) + "catalog.json", {
        headers: gzip ? { Accept: "application/gzip" } : undefined,
        credentials: edition === "fish" ? "same-origin" : "omit",
        cache: "no-store", redirect: "error",
        signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
    });
    if (!response.ok) throw new Error("Broadcast unavailable");

    // 압축을 지원하지 않는 브라우저와 기존 서버는 일반 JSON 경로를 유지한다.
    if (gzip && response.headers.get("content-type") === "application/gzip" && response.body) {
        const unpacked = response.body.pipeThrough(new DecompressionStream("gzip"));
        return decodeCatalog(await new Response(unpacked).json(), edition);
    }
    return decodeCatalog(await response.json(), edition);
}
