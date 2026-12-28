import type { ImageRegion } from "./compose";

type Rect = { x: number; y: number; r: number; b: number };
type Column = Rect & { segment: ImageRegion };
type Block = Rect & { columns: Column[] };

// 손상된 좌표는 그룹 후보에서 제외하고 기존 식자기의 안전 검사를 유지한다.
function column(segment: ImageRegion, width: number, height: number): Column | null {
    const p = segment.polygon;
    if (p.length !== 4 || p.some(([x, y]) =>
        !Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0 || x > width || y > height
    )) return null;
    // 퇴화하거나 뒤집힌 일부 변으로 자기 교차하는 사각형은 영역을 추정하지 않는다.
    const turns = p.map(([a, b], i) => {
        const [c, d] = p[(i + 1) % 4], [e, f] = p[(i + 2) % 4];
        return (c - a) * (f - d) - (d - b) * (e - c);
    });
    if (!turns.every(t => t > 0) && !turns.every(t => t < 0)) return null;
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

/** 좌표와 읽기 순서만 사용한다. 번역이 비었거나 검토 중인 열은 이웃과 함께 덮어쓰지 않는다. */
export function verticalBlocks(regions: readonly ImageRegion[], width: number, height: number) {
    const entries = regions.map(r => column(r, width, height)).filter((c): c is Column => !!c);
    const blocks: Block[] = [];
    let active: Block | undefined;
    for (const item of entries.slice().sort((a, b) => (a.segment.readingOrder ?? 0) - (b.segment.readingOrder ?? 0))) {
        const { segment, x, y, r, b } = item;
        if (segment.writingMode !== "vertical-rtl" || b - y < (r - x) * 1.6
            || !segment.translatedText?.trim() || segment.needsReview) {
            active = undefined;
            continue;
        }
        if (active && adjacent(active.columns[active.columns.length - 1], item)) {
            active.columns.push(item);
            active.x = Math.min(active.x, x);
            active.r = Math.max(active.r, r);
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

// 밝은 단색 원고에만 적용한다. 둘레에 선이나 농담 변화가 있는 경우에는 기존 흰 바탕 검사를 유지한다.
function solidPanel(data: Uint8ClampedArray, w: number, h: number) {
    const [r, g, b] = data;
    if (Math.min(r, g, b) < 180 || Math.max(r, g, b) < 220) return null;

    // 모서리만 같고 중간에 경계가 있는 영역을 배제하기 위해 바깥 네 변 전체를 확인한다.
    const same = (p: number) => data[p] === r && data[p + 1] === g
        && data[p + 2] === b && data[p + 3] === 255;
    for (let col = 0; col < w; col++) {
        if (!same(4 * col) || !same(4 * ((h - 1) * w + col))) return null;
    }
    for (let row = 1; row < h - 1; row++) {
        if (!same(4 * row * w) || !same(4 * ((row + 1) * w - 1))) return null;
    }
    return [r, g, b];
}

// 바깥으로 이어진 선과 그림은 보존하고 열 안의 글자만 원래 바탕색으로 복원한다.
function cleanPanel(ctx: CanvasRenderingContext2D, group: Block) {
    const pad = 10;
    const x = Math.max(0, group.x - pad), y = Math.max(0, group.y - pad);
    const w = Math.min(ctx.canvas.width, group.r + pad) - x;
    const h = Math.min(ctx.canvas.height, group.b + pad) - y;
    const image = ctx.getImageData(x, y, w, h);
    const data = image.data;
    const mask = new Uint8Array(w * h);
    const solid = solidPanel(data, w, h);
    const [red, green, blue] = solid ?? [255, 255, 255];
    let background = 0;
    for (let i = 0; i < mask.length; i++) {
        const p = i * 4;
        if (solid ? data[p] === red && data[p + 1] === green && data[p + 2] === blue && data[p + 3] === 255
            : Math.min(data[p], data[p + 1], data[p + 2], data[p + 3]) >= 235) background++;
        else mask[i] = 1;
    }
    if (background < w * h * (solid ? 0.75 : 0.62)) return null;

    // 색이 다른 연결 성분 중 바깥으로 이어지거나 OCR 다각형에서 벗어난 것은 지우지 않는다.
    const ink = new Uint8Array(mask.length);
    for (const { segment } of group.columns) {
        // 볼록 사각형의 각 행과 두 변이 만나는 구간을 합친다. 픽셀마다 벡터 경로를 검사하지 않는다.
        const points = segment.polygon;
        for (let row = 0; row < h; row++) {
            const cy = y + row + 0.5;
            let left = w, right = 0;
            for (let k = 0; k < 4; k++) {
                const [a, b] = points[k], [c, d] = points[(k + 1) % 4];
                if ((b > cy) === (d > cy)) continue;
                const u = a + (c - a) * (cy - b) / (d - b) - x;
                left = Math.min(left, u);
                right = Math.max(right, u);
            }
            if (left < right) ink.fill(1, row * w + Math.ceil(left - 0.5), row * w + Math.floor(right + 0.5));
        }
    }

    // 세로 열 아래쪽의 끊긴 구두점만 수 픽셀까지 허용한다. 좌우로 빠지는 그림 선은 보호한다.
    const tail = Math.min(6, Math.floor((w - 2 * pad) / group.columns.length * 0.075));
    const queue = new Int32Array(mask.length);
    const steps = [-w - 1, -w, -w + 1, -1, 1, w - 1, w, w + 1];
    let erased = 0;
    for (let seed = 0; seed < mask.length; seed++) {
        if (mask[seed] !== 1) continue;
        let end = 1;
        let edge = false;
        let inside = false;
        let outside = 0;
        let below = true;
        let minU = w, maxU = 0, minV = h, maxV = 0;
        queue[0] = seed;
        mask[seed] = 2;
        for (let i = 0; i < end; i++) {
            const k = queue[i], u = k % w, v = Math.floor(k / w);
            if (!edge && below) {
                minU = Math.min(u, minU);
                maxU = Math.max(u, maxU);
                minV = Math.min(v, minV);
                maxV = Math.max(v, maxV);
                if (!ink[k]) {
                    outside++;
                    if (!tail || v < tail || !ink[k - w * tail]) below = false;
                } else if (data[k * 4] < 160) inside = true;
            }
            if (!u || u === w - 1 || !v || v === h - 1) edge = true;
            for (const d of steps) {
                const j = k + d;
                if (mask[j] !== 1 || Math.abs(j % w - u) > 1) continue;
                queue[end++] = j;
                mask[j] = 2;
            }
        }
        // 대다수가 안에 있고 짧고 둥근 획만 포함한다. 경계에 닿거나 길게 이어지면 그대로 둔다.
        const shortTail = below && outside * 2 < end && maxU - minU <= tail * 3 && maxV - minV <= tail * 3
            && Math.min(maxU - minU, maxV - minV) >= tail;
        if (!edge && (!outside || shortTail) && inside) {
            erased += end;
            for (let i = 0; i < end; i++) {
                const p = queue[i] * 4;
                data[p] = red;
                data[p + 1] = green;
                data[p + 2] = blue;
                mask[queue[i]] = 0;
            }
        }
    }
    if (!erased || erased > w * h * 0.34) return null;

    // 각 행까지 이어진 빈 높이를 스택으로 훑어 테두리와 그림을 침범하지 않는 내부 사각형을 찾는다.
    const heights = new Int32Array(w + 1);
    const stack = new Int32Array(w + 1);
    let score = 0;
    let chosen: { cx: number; cy: number; width: number; height: number } | undefined;
    const margin = Math.max(4, Math.round(Math.min(w, h) * 0.04));
    for (let row = 0; row < h; row++) {
        let top = 0;
        for (let u = 0; u <= w; u++) {
            // 압축 잡음 한 점이 문장 전체를 가리지 않게 하되 실제 획과 회색 배경은 경계로 유지한다.
            const k = row * w + u;
            heights[u] = u === w || (mask[k] && (solid || data[k * 4] < 218)) ? 0 : heights[u] + 1;
            while (top && heights[stack[top - 1]] >= heights[u]) {
                const rows = heights[stack[--top]];
                const start = top ? stack[top - 1] + 1 : 0;
                const cols = u - start;
                if (cols < w * 0.45 || rows < h * 0.35 || Math.min(cols, rows) <= 2 * margin) continue;

                const midX = (u + start) / 2, midY = row + 1 - rows / 2;
                const offset = Math.abs(midX / w - 0.5) + Math.abs(midY / h - 0.5);
                const size = cols * rows * (1 - offset);
                if (offset < 0.3 && size > score) {
                    score = size;
                    chosen = { cx: x + midX, cy: y + midY, width: cols - margin * 2, height: rows - margin * 2 };
                }
            }
            stack[top++] = u;
        }
    }
    return chosen && { image, x, y, ...chosen };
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
        // 공백 자체가 줄을 넘으면 이전 행 끝에 보존한다. 공백만 별도 행으로 밀리지 않게 한다.
        if (line && /^\s+$/u.test(word)) {
            line += word;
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

/** 자동 번역한 세로 열의 경계만 다듬는다. 편집한 묶음은 입력 공백과 부호까지 보존한다. */
export function joinKoreanColumns(parts: readonly string[], edited: boolean) {
    if (edited) return parts.join(" ");

    // 조사와 닫는 부호 앞에는 공백을 삽입하지 않는다. 숫자의 자릿점과 본문 내부는 유지한다.
    const clauses = parts.map((raw, i) => {
        const part = raw.trim();
        if (!i || /^[,，.!?…。！？：:;”’」』)]/u.test(part)
            || /^(?:은|는|이|가|에|에서|에게|을|를|와|과|의|으로|도|만(?:입니다|이에요)?|로|까지|부터|입니다|이에요|예요)(?=\s|$|[,.!?])/u.test(part)) {
            return part;
        }
        return " " + part;
    });

    // 열 경계에서 쉼표 뒤에 인용이 시작될 때만 띄운다. 짝이 있는 중첩 인용은 삭제하지 않는다.
    const joined = clauses.map((part, i) => i && /^[,，][“‘「『]/u.test(part)
        ? part.slice(0, 1) + " " + part.slice(1) : part).join("");
    if (joined.startsWith("“") && joined.endsWith("”") && /[,，] “/u.test(joined)
        && joined.split("“").length === 3 && joined.split("”").length === 2) {
        // 열 시작의 중복 인용 오류가 확실한 경우에만 간접 의문의 서술격을 인용 바깥으로 옮긴다.
        return joined.slice(1).replace(/(느냐|인가|는가)입니다”$/u, "$1”입니다");
    }
    return joined;
}

/** 배경과 글자가 모두 안전하게 들어가는 경우에만 묶음 전체를 한 번에 반영한다. */
export function paintVerticalBlock(ctx: CanvasRenderingContext2D, group: Block) {
    const panel = cleanPanel(ctx, group);
    if (!panel) return false;
    // 번역 경계의 조사 앞에는 별도 공백을 만들지 않는다. 수동 수정한 글은 그대로 이어 붙인다.
    const edited = group.columns.some(c => c.segment.edited);
    const parts = group.columns.map(c => c.segment.translatedText ?? "");
    const text = joinKoreanColumns(parts, edited);
    if (text.length > panel.width * panel.height / 10) return false;

    ctx.save();
    try {
        const start = Math.min(64, Math.floor(panel.width / 4), Math.floor(panel.height / 3));
        // 매 글꼴 크기를 순서대로 재는 대신, 전체 문구가 들어가는 최대 크기를 이분 탐색한다.
        let low = 6, high = start;
        let fit: { lines: string[]; size: number; font: string } | undefined;
        while (low <= high) {
            const size = Math.floor((low + high) / 2);
            ctx.font = '700 ' + size + 'px "Noto Sans KR", "Apple SD Gothic Neo", sans-serif';
            const lines = wrap(ctx, text, panel.width);
            if (lines.length * size * 1.3 > panel.height
                || lines.some(line => ctx.measureText(line.trimEnd()).width > panel.width)) {
                high = size - 1;
            } else {
                fit = { lines, size, font: ctx.font };
                low = size + 1;
            }
        }
        if (!fit) return false;
        // 긴 어절을 쪼개 한두 글자만 남기기보다 글꼴을 조금 줄여 단어 단위로 재배치한다.
        // 공백이 없는 장문과 직접 지정한 줄바꿈은 기존 크기와 순서를 우선한다.
        ctx.font = fit.font;
        if (/\s/u.test(text) && !/[\r\n]/u.test(text) && text.length <= 512) {
            const longest = text.split(/\s+/u).reduce(
                (max, word) => Math.max(max, ctx.measureText(word).width), 0,
            );
            const preferred = Math.floor(fit.size * panel.width / longest);
            if (preferred < fit.size && preferred >= Math.max(6, fit.size * 0.65)) {
                ctx.font = '700 ' + preferred + 'px "Noto Sans KR", "Apple SD Gothic Neo", sans-serif';
                const rows = wrap(ctx, text, panel.width);
                if (rows.length * preferred * 1.3 <= panel.height
                    && rows.every(row => ctx.measureText(row.trimEnd()).width <= panel.width)) {
                    fit = { lines: rows, size: preferred, font: ctx.font };
                }
            }
        }
        const { lines, size, font } = fit;
        ctx.font = font;

        // 원문 제거는 전체 문구가 들어간 뒤에만 확정한다.
        ctx.putImageData(panel.image, panel.x, panel.y);
        ctx.textBaseline = "middle";
        ctx.textAlign = "center";
        ctx.fillStyle = "#141414";
        ctx.beginPath();
        ctx.rect(panel.cx - panel.width / 2, panel.cy - panel.height / 2, panel.width, panel.height);
        ctx.clip();
        lines.forEach((line, i) => ctx.fillText(
            line, panel.cx + (ctx.measureText(line).width - ctx.measureText(line.trimEnd()).width) / 2, panel.cy + (i - (lines.length - 1) / 2) * size * 1.3,
        ));
        return true;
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
export function possibleSymbols(regions: readonly ImageRegion[], blocks: Block[], ctx: CanvasRenderingContext2D) {
    const suspect = new Set<string>();
    const heights = blocks.flatMap(block => block.columns.map(c => c.b - c.y)).sort((a, b) => a - b);
    if (blocks.length < 2 || heights.length < 5) return suspect;

    // 세로 본문 대비 현저히 작고, 가로로 판정된 한 글자들이 위아래에 겹치는 경우만 보류한다.
    const limit = heights[Math.floor(heights.length / 2)] / 8;
    const tiny = regions.filter(s => s.writingMode === "horizontal-ltr"
        && !s.needsReview && !s.edited
        && Array.from(s.sourceText?.trim() ?? "").length === 1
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
