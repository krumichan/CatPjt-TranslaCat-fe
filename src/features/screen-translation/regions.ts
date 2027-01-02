import type { Region } from "./model";
import { inside, overlaps, restoreLayout, type Layout } from "./outputLayout";

export { overlaps } from "./outputLayout";

export const maxAreas = 10;
export const intervals = { fast: 280, normal: 800, slow: 2400 };
export const routes = ["local", "ruby", "off", "server", "ai"] as const;
export type Route = typeof routes[number];
export type Rule = Region & {
    id: number;
    name: string;
    mode: Route;
    priority: keyof typeof intervals;
    font: number;
    original: boolean;
};
export type Preset = { game: string; areas: Rule[]; layout?: Layout };

/** 저장소에서 가져온 값도 동일하게 검증하고, 허용된 설정만 새 객체로 복사한다. */
export function cleanRules(raw: unknown): Rule[] | null {
    if (!Array.isArray(raw) || !raw.length || raw.length > maxAreas) return null;
    const result: Rule[] = [];
    for (const item of raw) {
        if (!item || typeof item !== "object") return null;
        const { id, name, mode, priority, font, original, x, y, w, h } = item as Rule;

        // ID와 이름이 중복되면 동의 범위 및 결과 표시가 모호해진다.
        if (!Number.isInteger(id) || id < 1 || id > maxAreas ||
            typeof name !== "string" || !name.trim() || name.length > 32 ||
            !routes.includes(mode) || !Object.hasOwn(intervals, priority) ||
            typeof priority !== "string" || typeof original !== "boolean" ||
            !Number.isInteger(font) || (font !== 0 && (font < 14 || font > 48))) return null;

        // 잘못된 좌표를 전체 화면으로 확대하거나 암묵적으로 보정하지 않는다.
        if (!inside(item) || result.some(a =>
                a.id === id || a.name === name.trim() || overlaps(a, item))) return null;
        result.push({ id, name: name.trim(), mode, priority, original, font, x, y, w, h });
    }
    return result;
}

/** 읽기·쓰기 모두 같은 형식을 사용한다. 손상된 목록에 새 설정을 덮어쓰지 않는다. */
function cleanPresets(raw: unknown): Preset[] {
    if (!Array.isArray(raw)) throw Error("presets");
    const list: Preset[] = [];
    for (const entry of raw) {
        const game = typeof entry?.game === "string" ? entry.game.trim() : "";
        const areas = cleanRules(entry?.areas);
        if (!game || game.length > 64 || !areas || list.some(p => p.game === game)) throw Error("presets");
        const layout = restoreLayout(entry.layout, areas);
        list.push(layout.mode === "auto" && !layout.boxes.length ? { game, areas } : { game, areas, layout });
    }
    return list;
}

/** 게임 배치만 계정별 브라우저 공간에서 읽는다. 적용과 전송 승인은 별도 조작이 필요하다. */
export function readPresets(storage: Storage, account: string) {
    if (!account) throw Error("account");
    return cleanPresets(JSON.parse(storage.getItem("tc:screen:regions:v1:" + account) ?? "[]"));
}

/** 다른 게임의 최근 저장을 유지하며, 영역 목록이 없으면 선택한 게임만 지운다. */
export function writePreset(storage: Storage, account: string, game: string, areas?: Rule[], layout?: Layout) {
    const list = readPresets(storage, account).filter(p => p.game !== game.trim());
    if (areas) list.unshift(layout ? { game, areas, layout } : { game, areas });
    const next = cleanPresets(list);
    storage.setItem("tc:screen:regions:v1:" + account, JSON.stringify(next));
    return next;
}

/** 인식 제외 영역을 제거하고 첫 검사와 번역 대기열에 같은 우선순위를 적용한다. */
export function activeRules(areas: Rule[]) {
    return areas.filter(a => a.mode !== "off").sort((a, b) => intervals[a.priority] - intervals[b.priority]);
}
