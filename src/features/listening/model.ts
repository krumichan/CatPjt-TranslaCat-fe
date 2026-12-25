/** 한 회차에서 한 화자가 발화한 구간. 모든 시각은 원본 음원의 밀리초 단위다. */
export type Line = {
    speaker: string;
    ja: string;
    ko: string;
    reading: string;
    term?: string;
    note?: string;
    startMs: number;
    endMs: number;
    response?: { speaker: string; ja: string; ko: string; startMs: number; endMs: number };
};

export type Channel = "radio" | "shorts" | "world" | "drama";
export type Episode = {
    id: string;
    title: string;
    level: string;
    kind: Channel;
    slot?: string;
    audio?: string;
    lines: Line[];
};

export type Mark = { episode: string; line: number; kind: "saved" | "rewind" };
export type Tab = "home" | Channel | Mark["kind"] | "insights";
export type Selection = { episode: Episode; line: number };
export type Mode = "normal" | "repeat" | "sandwich" | "slow";
export type Step = "original" | "slow" | "meaning" | "again";
export type Caption = "ja" | "dual" | "delay" | "tap" | "off";

export const tabs: Tab[] = ["home", "radio", "shorts", "world", "drama", "rewind", "saved", "insights"];

/** 허용된 HTTPS 출처의 같은 공개 파일과 대사 번호에만 계정 기록을 연결한다. */
export function reviewable(
    publicEpisodes: Episode[],
    catalog: Episode[],
    assetOrigin = process.env.NEXT_PUBLIC_LISTENING_ASSET_ORIGIN ?? "https://translacat.vercel.app",
) {
    // 잘못된 설정은 기록 연결만 중단한다. 재생 소스에는 서버에서 받은 URL을 사용하지 않는다.
    let origin: string;
    try {
        const url = new URL(assetOrigin);
        if (url.protocol !== "https:" || (assetOrigin !== url.origin && assetOrigin !== url.origin + "/")) return [];
        origin = url.origin;
    } catch {
        return [];
    }

    // 회차 ID와 공개판의 파일 버전을 확인하고, 비공개 음원과 다른 경로는 제외한다.
    const byId = new Map(catalog.map((ep) => [ep.id, ep]));
    return publicEpisodes.filter((episode) => {
        const server = byId.get(episode.id);
        if (!episode.audio || !/^\/listening-assets\/[a-zA-Z0-9_-]+\.m4a$/.test(episode.audio)) return false;
        if (server?.audio !== origin + episode.audio) return false;

        // 배포 순서에 따른 일시적인 목록 차이는 해당 회차에만 영향을 준다.
        return episode.lines.length === server.lines.length && episode.lines.every((row, i) => {
            const other = server.lines[i];
            return row.ja === other.ja && row.speaker === other.speaker
                && row.startMs === other.startMs && row.endMs === other.endMs;
        });
    });
}

/** 재생 위치 직전의 마지막 발화 시작점을 찾는다. 짧은 무음에서는 이전 자막을 남긴다. */
export function findLine(lines: Line[], ms: number) {
    let low = 0;
    let high = lines.length;
    while (low < high) {
        const middle = Math.floor((low + high) / 2);
        if (lines[middle].startMs <= ms) low = middle + 1;
        else high = middle;
    }
    return Math.max(0, low - 1);
}

/** 표시한 대사를 해당 시점부터 다시 재생하도록 선택 목록을 만든다. */
export function selections(episodes: Episode[], marks: Mark[], tab: Tab, hour: number): Selection[] {
    if (tab === "saved" || tab === "rewind" || tab === "insights") {
        const byId = new Map(episodes.map((episode) => [episode.id, episode]));
        return marks.flatMap((mark) => {
            const episode = byId.get(mark.episode);
            if (mark.kind !== (tab === "insights" ? "rewind" : tab) || !episode?.lines[mark.line]) return [];
            return [{ episode, line: mark.line }];
        });
    }

    // 월드에서는 현재 시간대의 장면을 먼저 보여 주되 나머지 장면도 선택할 수 있다.
    const slot = hour < 5 || hour >= 18 ? "night" : hour < 11 ? "morning" : "day";
    const selected = episodes.filter((episode) => tab === "home" || episode.kind === tab);
    if (tab === "world") selected.sort((a, b) => Number(b.slot === slot) - Number(a.slot === slot));
    return selected.map((episode) => ({ episode, line: 0 }));
}

/** 한 대사 안에서만 반복 단계를 결정한다. null은 다음 대사로 이동한다는 뜻이다. */
export function nextStep(mode: Mode, step: Step): Step | null {
    if (mode === "repeat") return "original";
    if (step === "original" && mode === "sandwich") return "meaning";
    if (step === "original" && mode === "slow") return "slow";
    if (step === "meaning" || step === "slow") return "again";
    return null;
}
