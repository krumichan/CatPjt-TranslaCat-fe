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
