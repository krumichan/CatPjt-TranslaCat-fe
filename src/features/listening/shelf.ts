import type { Broadcast } from "./broadcast";
import type { Mark } from "./model";
import { radioFormat } from "./radioFormat";

export type Entry = { episode: Broadcast; line: number; whole?: boolean };
export type Section = "discover" | "podcast" | "listeningShorts" | "radio" | "history" | Mark["kind"];
export type Position = { id: string; revision: string; line: number; kind?: Mark["kind"] | "episode" };

/** 표준판과 같은 ID인 회차는 관리자에게 Fish판 하나만 먼저 노출한다. */
export function collection(standard: Broadcast[], fish: Broadcast[], admin: boolean) {
    const selected = new Map<string, Broadcast>();
    for (const item of admin ? fish : []) selected.set(item.id, item);
    for (const item of standard) {
        if (!selected.has(item.id)) selected.set(item.id, item);
    }
    return Array.from(selected.values());
}

/** 공개판의 날짜형 무료 합성분은 OpenAI 음성으로 잘못 안내하지 않는다. */
export function voices(item: Broadcast) {
    if (isPrivate(item)) return "Fish 1 · Fish 2";
    return radioFormat(item.id) === "listeningShorts" ? "Kokoro · jf_alpha & jm_kumo" : "Marin · Cedar";
}

export function isPrivate(item: Broadcast) {
    return item.audio.startsWith("/api/listening/private/");
}

export function category(item: Broadcast) {
    const key = radioFormat(item.id);
    return key === "home" ? "radio" : key;
}

/** 실제 회차가 있는 레벨만 쉬운 순서대로 제공한다. */
export function availableLevels(catalog: Broadcast[], section: Section) {
    if (section !== "podcast" && section !== "listeningShorts") return [];
    const levels = catalog.filter((item) => category(item) === section).map((item) => item.level);
    return Array.from(new Set(levels)).sort().reverse();
}

/** 목록과 연속 재생에 같은 범위를 적용하고 원본 회차 순서를 유지한다. */
export function byLevel(catalog: Broadcast[], section: Section, level: string) {
    return catalog.filter((item) => category(item) === section && (!level || item.level === level));
}

/** 공개 URL이나 자막을 저장하지 않고 파일명 끝의 음원 지문으로 재녹음을 구분한다. */
export function position(item: Broadcast, line: number, kind?: Position["kind"]): Position {
    return { id: item.id, revision: item.audio.slice(-68, -4), line, kind };
}

/** 기기 기록은 이번 요청에서 실제로 받은 음원과 대사 범위 안에서만 복원한다. */
export function restore(entries: Position[], catalog: Broadcast[], kind?: Position["kind"]): Entry[] {
    return entries.flatMap((row) => {
        if (!row || row.kind !== kind || !Number.isInteger(row.line)) return [];
        const episode = catalog.find((item) =>
            item.id === row.id && position(item, 0).revision === row.revision);
        if (!episode?.lines[row.line]) return [];
        if (kind === "episode") return [{ episode, line: 0, whole: true }];
        return [{ episode, line: row.line }];
    });
}

/** 개인 표시는 대사별로, 이어 듣기는 같은 회차의 마지막 위치 하나만 유지한다. */
export function remember(entries: Position[], value: Position) {
    const remaining = entries.filter((row) => row.kind !== value.kind || row.id !== value.id
        || (value.kind && (row.revision !== value.revision || row.line !== value.line)));
    if (value.kind && remaining.length !== entries.length) return remaining;
    return [value, ...remaining].slice(0, value.kind ? 500 : 50);
}
