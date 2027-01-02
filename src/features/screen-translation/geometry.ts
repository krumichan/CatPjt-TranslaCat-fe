import { regionFrom } from "./engine";
import type { Region } from "./model";

export type Point = [number, number];
export type Drag = {
    id: number;
    mode: string;
    start: Point;
    before: Region | null;
};

export const handles = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

/** 원본이 축소돼도 테두리의 조작 폭은 화면 픽셀을 기준으로 삼는다. */
export function hit(box: Region | null, [x, y]: Point, dx: number, dy: number) {
    if (!box || x < box.x - dx || x > box.x + box.w + dx || y < box.y - dy || y > box.y + box.h + dy) {
        return "draw";
    }

    const horizontal = Math.min(dx, box.w / 3);
    const vertical = Math.min(dy, box.h / 3);
    const side = x <= box.x + horizontal ? "w" : x >= box.x + box.w - horizontal ? "e" : "";
    const edge = y <= box.y + vertical ? "n" : y >= box.y + box.h - vertical ? "s" : "";
    return edge + side || "move";
}

/** 포인터가 캔버스를 벗어나도 영상 좌표 안에서 이동하거나 반대편을 고정한 채 크기를 바꾼다. */
export function update({ mode, start, before }: Drag, [x, y]: Point): Region {
    if (!before || mode === "draw") return regionFrom(start, [x, y]);
    if (mode === "move") {
        return {
            ...before,
            x: Math.max(0, Math.min(1 - before.w, before.x + x - start[0])),
            y: Math.max(0, Math.min(1 - before.h, before.y + y - start[1])),
        };
    }

    return regionFrom(
        [mode.includes("w") ? x : before.x, mode.includes("n") ? y : before.y],
        [mode.includes("e") ? x : before.x + before.w, mode.includes("s") ? y : before.y + before.h],
    );
}
