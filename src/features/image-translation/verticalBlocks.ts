import type { ImageSegment } from "./model";

type Rect = { x: number; y: number; r: number; b: number };
type Column = Rect & { segment: ImageSegment };
type Block = Rect & { columns: Column[] };

// 손상된 좌표는 그룹 후보에서 제외하고 기존 식자기의 안전 검사를 유지한다.
function column(segment: ImageSegment, width: number, height: number): Column | null {
    const p = segment.polygon;
    if (p.length !== 4 || p.some(([x, y]) =>
        !Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0 || x > width || y > height
    )) return null;
    const xs = p.map(([x]) => x);
    const ys = p.map(([, y]) => y);
    const x = Math.floor(Math.min(...xs)), y = Math.floor(Math.min(...ys));
    const r = Math.ceil(Math.max(...xs)), b = Math.ceil(Math.max(...ys));
    return r - x >= 8 && b - y >= 8 ? { segment, x, y, r, b } : null;
}

// 세로로 충분히 나란하고 중심이 오른쪽에서 왼쪽으로 이동하는 이웃만 묶는다.
function adjacent(a: Column, b: Column) {
    const gap = a.x - b.r;
    const size = Math.min(a.r - a.x, b.r - b.x);
    return gap >= -0.6 * size && gap <= 0.5 * size
        && Math.min(a.b, b.b) - Math.max(a.y, b.y) >= Math.min(a.b - a.y, b.b - b.y) * 0.55;
}

/** 좌표와 읽기 순서만 사용한다. 검토 중인 열은 이웃과 함께 덮어쓰지 않는다. */
export function verticalBlocks(regions: ImageSegment[], width: number, height: number) {
    const entries = regions.map(r => column(r, width, height)).filter((c): c is Column => !!c);
    const blocks: Block[] = [];
    let active: Block | undefined;
    for (const item of entries.slice().sort((a, b) => a.segment.readingOrder - b.segment.readingOrder)) {
        const { segment, x, y, r, b } = item;
        if (segment.writingMode !== "vertical-rtl" || b - y < (r - x) * 1.6
            || !segment.translatedText?.trim() || segment.needsReview) {
            active = undefined;
            continue;
        }
        if (active && adjacent(active.columns[active.columns.length - 1], item)) {
            active.columns.push(item);
            active.x = Math.min(active.x, x);
            active.y = Math.min(active.y, y);
            active.b = Math.max(active.b, b);
        } else {
            active = { x, y, r, b, columns: [item] };
            blocks.push(active);
        }
    }

    // 다른 미번역 열이나 인접한 말풍선과 겹치면 원래 경로에 남긴다.
    return blocks.filter(g => g.columns.length > 1 && (g.r - g.x) * (g.b - g.y) <= 1_500_000
        && !entries.some(c => !g.columns.includes(c)
            && g.x < c.r && c.x < g.r && g.y < c.b && c.y < g.b));
}

// 흰 바탕에서만 외부와 이어진 테두리와 삽화를 보존하고 열 안의 잉크를 분리한다.
function cleanPanel(ctx: CanvasRenderingContext2D, group: Block) {
    const pad = 10;
    const x = Math.max(0, group.x - pad), y = Math.max(0, group.y - pad);
    const w = Math.min(ctx.canvas.width, group.r + pad) - x;
    const h = Math.min(ctx.canvas.height, group.b + pad) - y;
    const image = ctx.getImageData(x, y, w, h);
    const data = image.data;
    const mask = new Uint8Array(w * h);
    let white = 0;
    for (let i = 0; i < mask.length; i++) {
        const p = i * 4;
        if (Math.min(data[p], data[p + 1], data[p + 2], data[p + 3]) >= 235) white++;
        else mask[i] = 1;
    }
    if (white < w * h * 0.62) return null;

    // 색이 다른 연결 성분 중 바깥으로 이어지거나 OCR 다각형에서 벗어난 것은 지우지 않는다.
    const ink = new Path2D();
    for (const { segment } of group.columns) {
        const points = segment.polygon;
        ink.moveTo(points[0][0] - x, points[0][1] - y);
        points.slice(1).forEach(([u, v]) => ink.lineTo(u - x, v - y));
        ink.closePath();
    }
    const queue = new Int32Array(mask.length);
    const steps = [-w - 1, -w, -w + 1, -1, 1, w - 1, w, w + 1];
    let erased = 0;
    for (let seed = 0; seed < mask.length; seed++) {
        if (mask[seed] !== 1) continue;
        let end = 1;
        let edge = false;
        let inside = false;
        let outside = false;
        queue[0] = seed;
        mask[seed] = 2;
        for (let i = 0; i < end; i++) {
            const k = queue[i], u = k % w, v = Math.floor(k / w);
            if (!edge && !outside) {
                if (!ctx.isPointInPath(ink, u + 0.5, v + 0.5)) outside = true;
                else if (data[k * 4] < 160) inside = true;
            }
            if (!u || u === w - 1 || !v || v === h - 1) edge = true;
            for (const d of steps) {
                const j = k + d;
                if (mask[j] !== 1 || Math.abs(j % w - u) > 1) continue;
                queue[end++] = j;
                mask[j] = 2;
            }
        }
        if (!edge && !outside && inside) {
            erased += end;
            for (let i = 0; i < end; i++) {
                const p = queue[i] * 4;
                data[p] = data[p + 1] = data[p + 2] = 255;
                mask[queue[i]] = 0;
            }
        }
    }
    if (!erased || erased > w * h * 0.34) return null;

    // 남은 그림과 닿지 않는 사각형을 행별로 구한다. 중앙에 작은 획이 남아도 옆 공간을 쓸 수 있다.
    const heights = new Int32Array(w + 1);
    const stack = new Int32Array(w + 1);
    let best = 0;
    let panel = null;
    for (let v = 0; v < h; v++) {
        let depth = 0;
        for (let u = 0; u <= w; u++) {
            heights[u] = u === w || mask[v * w + u] ? 0 : heights[u] + 1;
            while (depth && heights[stack[depth - 1]] > heights[u]) {
                const span = heights[stack[--depth]];
                const start = depth ? stack[depth - 1] + 1 : 0;
                const width = u - start - 12;
                const height = span - 12;
                if (width < Math.max(30, w * 0.4) || height < Math.max(30, h * 0.24)) continue;

                // 중앙에서 너무 벗어나지 않으면서 읽기 편한 넓은 곳을 우선한다.
                const cx = (start + u) / 2, cy = v + 1 - span / 2;
                const offset = Math.abs(cx / w - 0.5) + Math.abs(cy / h - 0.5);
                const score = width * height * (1 - offset);
                if (score <= best) continue;
                best = score;
                panel = { image, x, y, cx: x + cx, cy: y + cy, width, height };
            }
            stack[depth++] = u;
        }
    }
    return panel;
}

// 수신한 문구를 생략하지 않고 어절 단위로 줄을 나눈다. 한 줄보다 긴 단어만 글자 단위로 나눈다.
function wrap(ctx: CanvasRenderingContext2D, text: string, width: number) {
    const lines: string[] = [];
    let line = "";
    for (const word of text.split(/(\r\n|\n|[^\S\n\r]+)/u)) {
        if (word === "\n" || word === "\r\n") {
            lines.push(line);
            line = "";
            continue;
        }
        const next = line + word;
        if (ctx.measureText(next).width <= width) {
            line = next;
            continue;
        }
        if (line && word === " ") {
            lines.push(line + word);
            line = "";
            continue;
        }
        if (line) lines.push(line);
        line = "";
        for (const glyph of word) {
            if (line && ctx.measureText(line + glyph).width > width) {
                lines.push(line);
                line = "";
            }
            line += glyph;
        }
    }
    if (line) lines.push(line);
    return lines;
}

/** 배경과 글자가 모두 안전하게 들어가는 경우에만 묶음 전체를 한 번에 반영한다. */
export function paintVerticalBlock(ctx: CanvasRenderingContext2D, group: Block) {
    const panel = cleanPanel(ctx, group);
    if (!panel) return false;
    const text = group.columns.map(c => c.segment.translatedText ?? "").join(" ");
    if (text.length > panel.width * panel.height / 10) return false;

    ctx.save();
    try {
        const start = Math.min(64, Math.floor(panel.width / 4), Math.floor(panel.height / 3));
        for (let size = start; size >= 6; size--) {
            ctx.font = '700 ' + size + 'px "Noto Sans KR", "Apple SD Gothic Neo", sans-serif';
            const lines = wrap(ctx, text, panel.width);
            if (lines.length * size * 1.3 > panel.height
                || lines.some(line => ctx.measureText(line.trimEnd()).width > panel.width)) continue;

            // 원문 제거는 전체 문구가 들어간 뒤에만 확정한다.
            ctx.putImageData(panel.image, panel.x, panel.y);
            ctx.textBaseline = "middle";
            ctx.textAlign = "center";
            ctx.fillStyle = "#141414";
            lines.forEach((line, i) => ctx.fillText(
                line, panel.cx, panel.cy + (i - (lines.length - 1) / 2) * size * 1.3,
            ));
            return true;
        }
        return false;
    } finally {
        ctx.restore();
    }
}


// 짧은 대사와 구별하기 위해 두 상자를 둘러싼 여백까지 길게 이어지는 선을 확인한다.
function crossesDrawing(ctx: CanvasRenderingContext2D, a: Column, b: Column) {
    const span = Math.max(a.r - a.x, b.r - b.x);
    const margin = Math.ceil(span * 0.65);
    const left = Math.max(0, Math.min(a.x, b.x) - margin);
    const top = Math.max(0, Math.min(a.y, b.y) - margin);
    const w = Math.min(ctx.canvas.width, Math.max(a.r, b.r) + margin) - left;
    const h = Math.min(ctx.canvas.height, Math.max(a.b, b.b) + margin) - top;
    if (w <= 0 || h <= 0 || w * h > 200_000) return false;
    const data = ctx.getImageData(left, top, w, h).data;
    const seen = new Uint8Array(w * h);
    const queue = new Int32Array(w * h);

    // 상자의 글자와 분리된 바깥쪽 선은 근거로 쓰지 않는다.
    for (let seed = 0; seed < w * h; seed++) {
        if (seen[seed] || data[seed * 4] > 120) continue;
        let n = 1, intersects = false, border = false;
        queue[0] = seed;
        seen[seed] = 1;
        for (let i = 0; i < n; i++) {
            const p = queue[i], x = p % w, y = Math.floor(p / w);
            if (!x || !y || x === w - 1 || y === h - 1) border = true;
            if ((left + x >= a.x && left + x < a.r && top + y >= a.y && top + y < a.b)
                || (left + x >= b.x && left + x < b.r && top + y >= b.y && top + y < b.b)) intersects = true;
            if (border && intersects) return true;
            for (const q of [p - w, p - 1, p + 1, p + w]) {
                if (q < 0 || q >= seen.length || seen[q] || Math.abs(q % w - x) > 1 || data[q * 4] > 120) continue;
                seen[q] = 1;
                queue[n++] = q;
            }
        }
    }
    return false;
}

/** 세로 본문 사이에 별도로 밀집한 작은 기호는 검토 대상으로 남긴다. 단독 대사와 직접 수정한 글은 유지한다. */
export function possibleSymbols(regions: ImageSegment[], blocks: Block[], ctx: CanvasRenderingContext2D) {
    const suspect = new Set<string>();
    const heights = blocks.flatMap(block => block.columns.map(c => c.b - c.y)).sort((a, b) => a - b);
    if (blocks.length < 2 || heights.length < 5) return suspect;

    // 세로 본문 대비 현저히 작고, 가로로 판정된 한 글자들이 위아래에 겹치는 경우만 보류한다.
    const limit = heights[Math.floor(heights.length / 2)] / 8;
    const tiny = regions.filter(s => s.writingMode === "horizontal-ltr"
        && !s.needsReview && !("edited" in s)
        && Array.from(s.sourceText.trim()).length === 1
        && Array.from(s.translatedText?.trim() ?? "").length === 1)
        .map(s => column(s, ctx.canvas.width, ctx.canvas.height))
        .filter((c): c is Column => !!c && c.b - c.y < limit && c.r - c.x <= limit * 2);
    for (const a of tiny) {
        if (tiny.some(b => a !== b && Math.min(a.r, b.r) - Math.max(a.x, b.x)
            > Math.min(a.r - a.x, b.r - b.x) * 0.6 && Math.abs(a.y - b.y) < limit
            && crossesDrawing(ctx, a, b))) {
            suspect.add(a.segment.segmentId);
        }
    }
    return suspect;
}
