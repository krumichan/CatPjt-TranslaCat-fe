import type { Region } from "./model";
import type { Rule } from "./regions";

export type Placement = Region & { id: number };
export type Layout = { mode: "auto" | "original"; boxes: Placement[] };
export const autoLayout: Layout = { mode: "auto", boxes: [] };

/** 맞닿은 경계는 허용하되 겹친 영역은 적용하지 않는다. */
export function overlaps(a: Region, b: Region) {
    return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/** 원본 비율 기준의 사각형인지 확인한다. */
export function inside({ x, y, w, h }: Region) {
    return [x, y, w, h].every(Number.isFinite) && x >= 0 && y >= 0 && w > 0 && h > 0 &&
        x + w <= 1 && y + h <= 1;
}

/** 인식 설정의 객체 참조와 다른 필드는 결과 배치에 넘기지 않는다. */
export function place(id: number, { x, y, w, h }: Region): Placement {
    return { id, x, y, w, h };
}

/** 별도 위치가 없는 결과는 현재 인식 위치를 따른다. 제외 영역은 빈 공간으로 둔다. */
export function placements(areas: Rule[], boxes: Placement[]) {
    return areas.filter(a => a.mode !== "off").map(a =>
        place(a.id, boxes.find(b => b.id === a.id) ?? a));
}

/** 출력끼리만 비교한다. 화면에서 읽을 위치와 결과를 놓을 위치는 독립적이다. */
export function collisions(boxes: Placement[]) {
    return boxes.filter(a => boxes.some(b => a.id !== b.id && overlaps(a, b))).map(b => b.id);
}

/** 배치가 없는 기존 저장본은 자동 표시한다. 잘못된 표시 정보는 인식 규칙과 별도로 버린다. */
export function restoreLayout(raw: unknown, areas: Rule[]): Layout {
    if (!raw || typeof raw !== "object") return autoLayout;
    const { mode, boxes } = raw as Layout;
    if ((mode !== "auto" && mode !== "original") || !Array.isArray(boxes) || boxes.length > areas.length) {
        return autoLayout;
    }

    // 삭제한 번호, 중복 ID와 알 수 없는 필드가 현재 배치에 들어오지 않도록 한다.
    const safe: Placement[] = [];
    for (const box of boxes) {
        if (!box || typeof box !== "object" || !inside(box) || safe.some(b => b.id === box.id) ||
            !areas.some(a => a.mode !== "off" && a.id === box.id)) return autoLayout;
        safe.push(place(box.id, box));
    }
    return collisions(placements(areas, safe)).length ? autoLayout : { mode, boxes: safe };
}

/** 사용자가 수정한 영역만 저장한다. 인식 상자와 같은 위치로 돌리면 원본을 따라간다. */
export function changeBox(boxes: Placement[], rule: Rule, box: Region) {
    const others = boxes.filter(b => b.id !== rule.id);
    const same = box.x === rule.x && box.y === rule.y && box.w === rule.w && box.h === rule.h;
    return same ? others : [...others, place(rule.id, box)];
}

/** 방향키 이동과 우측·하단 크기 조절을 캔버스 안으로 제한한다. */
export function nudge(box: Region, dx: number, dy: number, resize: boolean): Region {
    const { x, y, w, h } = box;
    if (resize) {
        return {
            x, y,
            w: Math.min(1 - x, Math.max(Math.min(w, 0.03), w + dx)),
            h: Math.min(1 - y, Math.max(Math.min(h, 0.03), h + dy)),
        };
    }
    return { x: Math.max(0, Math.min(1 - w, x + dx)), y: Math.max(0, Math.min(1 - h, y + dy)), w, h };
}
