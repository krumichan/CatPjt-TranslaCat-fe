import { measureImageStep } from "./imageTiming";
import { paintVerticalBlock, possibleSymbols, verticalBlocks } from "./verticalBlocks";

/** 원본 픽셀 좌표를 쓰는 Capture와 웹툰 공통 식자 입력. 좌표를 모르는 번역은 목록에만 남긴다. */
export type ImageRegion = {
    segmentId: string;
    polygon: ReadonlyArray<readonly number[]>;
    translatedText: string | null;
    sourceText?: string;
    writingMode?: string;
    readingOrder?: number;
    confidence?: number | null;
    needsReview?: boolean;
    edited?: boolean;
    /** 웹툰 전용 분석이 원화 보존을 명시했을 때만 인접 자막으로 전환한다. */
    preserveArtwork?: boolean;
};

type Input = {
    image: HTMLImageElement | ImageBitmap;
    width: number;
    height: number;
    targetLanguage: string;
    regions: readonly ImageRegion[];
    signal?: AbortSignal;
};

type Box = { x: number; y: number; w: number; h: number };
type Context = CanvasRenderingContext2D;
type Pixel = [number, number, number];

/** 네 꼭짓점 모두가 원본 안에 있어야 한다. 잘못된 좌표로 다른 그림을 지우지 않는다. */
function bounds(region: ImageRegion, width: number, height: number): Box | null {
    const points = region.polygon;
    if (points.length !== 4 || points.some(([x, y]) => !Number.isFinite(x) || !Number.isFinite(y)
        || x < 0 || x > width || y < 0 || y > height)) return null;

    const xs = points.map(([x]) => x);
    const ys = points.map(([, y]) => y);
    const x = Math.floor(Math.min(...xs));
    const y = Math.floor(Math.min(...ys));
    const w = Math.ceil(Math.max(...xs)) - x;
    const h = Math.ceil(Math.max(...ys)) - y;

    // 가늘게 기울어진 사각형의 바깥 그림을 덮지 않도록 면적과 상한을 확인한다.
    const twice = points.reduce((sum, [a, b], i) => {
        const [c, d] = points[(i + 1) % 4];
        return sum + a * d - c * b;
    }, 0);
    if (w < 5 || h < 5 || w * h > 4_000_000 || Math.abs(twice) < 1.25 * w * h) return null;
    if (w >= 8 && h >= 8) return { x, y, w, h };

    // 작은 원문은 실제 영역을 검증한 뒤에만 최소 식자 여백을 붙인다. 인접 영역과 충돌하면 아래에서 원본을 유지한다.
    if (width < 8 || height < 8) return null;
    const paddedW = Math.min(width, Math.max(8, w + 2));
    const paddedH = Math.min(height, Math.max(8, h + 2));
    return {
        x: Math.max(0, Math.min(width - paddedW, x - Math.floor((paddedW - w) / 2))),
        y: Math.max(0, Math.min(height - paddedH, y - Math.floor((paddedH - h) / 2))),
        w: paddedW, h: paddedH,
    };
}

/** 서로 닿기만 하는 영역은 독립적으로 식자한다. */
function overlaps(a: Box, b: Box) {
    return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/** 채널별 최대 차이로 무채색 말풍선과 주변 선을 구분한다. */
function distance(a: Pixel, b: Pixel) {
    return Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));
}

/** 원문 밖의 경계색을 읽어 단색 배경을 감지하고, 닫힌 말풍선의 여백까지만 식자 폭을 넓힌다. */
function background(ctx: Context, box: Box, others: Box[]) {
    const { x, y, w, h } = box;
    const pad = Math.min(96, Math.round(Math.max(w, h) * 0.42));
    const left = Math.max(0, x - pad);
    const top = Math.max(0, y - pad);
    const right = Math.min(ctx.canvas.width, x + w + pad);
    const bottom = Math.min(ctx.canvas.height, y + h + pad);
    const pixels = ctx.getImageData(left, top, right - left, bottom - top);

    // 가장자리에 닿는 글자는 같은 행의 마지막 픽셀까지만 참조한다.
    function pixel(u: number, v: number): Pixel {
        const i = (Math.min(bottom - 1, Math.max(top, v)) - top) * pixels.width
            + Math.min(right - 1, Math.max(left, u)) - left;
        return [pixels.data[4 * i], pixels.data[4 * i + 1], pixels.data[4 * i + 2]];
    }

    // 원문 잉크가 일부 섞여도 대표색을 유지하도록 경계의 중앙값을 쓴다.
    const samples: Pixel[] = [];
    for (let i = 0; i < 20; i++) {
        const u = x + Math.floor(w * (i + 0.5) / 20);
        const v = y + Math.floor(h * (i + 0.5) / 20);
        samples.push(pixel(u, y - 1), pixel(u, y + h), pixel(x - 1, v), pixel(x + w, v));
    }
    const color = [0, 1, 2].map(k => samples.map(p => p[k]).sort((a, b) => a - b)[40]) as Pixel;
    const flat = samples.filter(p => distance(p, color) <= 28).length >= 68;
    const area = { ...box };
    if (flat) {
        // 좌우·상하의 새 테두리가 계속 같은 색일 때만 확장한다. 다른 번역과 겹치면 원래 크기를 쓴다.
        for (const horizontal of [true, false]) {
            const max = horizontal ? Math.min(x - left, right - x - w) : Math.min(y - top, bottom - y - h);
            for (let step = 1; step <= max; step++) {
                const next = horizontal
                    ? { ...area, x: x - step, w: w + step * 2 }
                    : { ...area, y: y - step, h: h + step * 2 };
                if (others.some(other => other !== box && overlaps(next, other))) break;
                let clean = true;
                for (let i = 0; i < (horizontal ? next.h : next.w); i += 2) {
                    const a = horizontal ? pixel(next.x, next.y + i) : pixel(next.x + i, next.y);
                    const b = horizontal ? pixel(next.x + next.w - 1, next.y + i) : pixel(next.x + i, next.y + next.h - 1);
                    if (distance(a, color) > 30 || distance(b, color) > 30) {
                        clean = false;
                        break;
                    }
                }
                if (!clean) break;
                Object.assign(area, next);
            }
        }
    }
    return { area, color, pixel, flat };
}

/** 상자 밖까지 이어지는 얇은 선은 글자와 함께 지워지기 쉽다. 양끝과 내부 진행 방향이 모두 맞을 때만 잇는다. */
function crossingLine(box: Box, bg: ReturnType<typeof background>) {
    const { x, y, w, h } = box;
    if (Math.min(w, h) < 16) return;
    type End = { x: number; y: number; span: number; horizontal: boolean; color: Pixel };
    const ends: End[] = [];

    // 글자 바깥 한 줄에서 주변과 명확히 다른 좁은 띠만 후보로 만든다.
    for (const side of [0, 1, 2, 3]) {
        const horizontal = side < 2;
        const length = horizontal ? w : h;
        const row = side === 0 ? y - 1 : y + h;
        const column = side === 2 ? x - 1 : x + w;
        const at = (i: number) => horizontal ? bg.pixel(x + i, row) : bg.pixel(column, y + i);
        let start = -1;
        for (let i = 0; i < length; i++) {
            if (distance(at(i), bg.color) > 88) {
                if (start < 0) start = i;
                continue;
            }
            if (start > 0 && i - start <= 28) {
                const color = at(Math.floor((start + i) / 2));
                const middle = (start + i) / 2;
                ends.push({
                    x: horizontal ? x + middle : column + 0.5,
                    y: horizontal ? row + 0.5 : y + middle,
                    span: i - start, horizontal, color,
                });
                if (ends.length > 8) return;
            }
            start = -1;
        }
    }

    // 선의 투영 두께가 일치하고 두 끝을 넘어선 픽셀도 같은 색인지 확인한다.
    if (ends.length !== 2) return;
    const [a, b] = ends;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = Math.hypot(dx, dy);
    if (length < 20 || distance(a.color, b.color) > 25) return;
    const thickness = (end: End) => end.span * Math.abs(end.horizontal ? dy : dx) / length;
    const width = (thickness(a) + thickness(b)) / 2;
    if (width < 1 || width > 6 || Math.abs(thickness(a) - thickness(b)) > 1) return;
    const sample = (t: number) => bg.pixel(Math.floor(a.x + dx * t), Math.floor(a.y + dy * t));
    if (distance(sample(-3 / length), a.color) > 45 || distance(sample(1 + 3 / length), b.color) > 45) return;

    // 두 윤곽선이 우연히 마주 보더라도 실제 중간에 선이 없으면 그리지 않는다.
    let matching = 0;
    for (let i = 1; i <= 32; i++) {
        if (distance(sample(i / 33), a.color) < 40) matching++;
    }
    if (matching >= 23) return { a, b, width };
}

/** 칠할 수 있는 영역은 OCR 상자 내부로 제한한다. 가장자리가 균일해도 내부에 그림이 있는지 검사한다. */
function restore(ctx: Context, box: Box, bg: ReturnType<typeof background>) {
    const { x, y, w, h } = box;
    const patch = ctx.getImageData(x, y, w, h);
    const pixels = patch.data;
    const ink = new Uint8Array(w * h);
    let marked = 0;
    let variation = 0;
    let tinted = 0;

    // 네 방향의 경계로 배경을 추정한다. 추정과 명도 차이가 큰 획만 복원 후보로 잡는다.
    const upper = Array.from({ length: w }, (_, i) => bg.pixel(x + i, y - 1));
    const lower = upper.map((_, i) => bg.pixel(x + i, y + h));
    const weight = h / (w + h);
    for (let j = 0; j < h; j++) {
        const a = bg.pixel(x - 1, y + j);
        const b = bg.pixel(x + w, y + j);
        const v = (j + 1) / (h + 1);
        for (let i = 0; i < w; i++) {
            const u = (i + 1) / (w + 1);
            const p = j * w + i;
            const offset = 4 * p;
            const red = pixels[offset];
            const green = pixels[offset + 1];
            const blue = pixels[offset + 2];
            if (Math.max(red, green, blue) - Math.min(red, green, blue) > 12 || pixels[offset + 3] < 250) tinted++;
            let delta = 0;
            let difference = 0;
            for (let k = 0; k < 3; k++) {
                const row = a[k] * (1 - u) + b[k] * u;
                const column = upper[i][k] * (1 - v) + lower[i][k] * v;
                const estimate = bg.flat ? bg.color[k] : row * weight + column * (1 - weight);
                const error = pixels[4 * p + k] - estimate;
                delta += error * (k === 1 ? 0.6 : k === 0 ? 0.3 : 0.1);
                difference = Math.max(difference, Math.abs(error));
            }
            if (Math.abs(delta) > 52 && pixels[4 * p + 3] > 180) {
                ink[p] = 1;
                marked++;
            } else if (difference > 12 || pixels[4 * p + 3] < 250) variation++;
        }
    }

    // 말풍선 안쪽도 평탄한 경우만 일괄 처리한다. 색이나 투명도가 섞이면 원래 배경을 보존한다.
    const crossing = crossingLine(box, bg);
    // 작고 흰 말풍선의 회색 획 가장자리는 압축 잔상이므로 함께 지운다.
    const monochrome = w * h <= 8000 && Math.min(...bg.color) >= 240 && tinted === 0 && variation < w * h * 0.22;
    if (!crossing && bg.flat && (variation < w * h * 0.03 || monochrome) && marked < w * h * 0.65) {
        ctx.fillStyle = "rgb(" + bg.color.join(",") + ")";
        ctx.fillRect(x, y, w, h);
        return;
    }
    if (!marked || marked > w * h * 0.65) return;

    // 안티앨리어싱 가장자리를 한 픽셀 확장하고, 이미 칠한 화소가 이웃의 근거가 되지 않게 한다.
    const mask = ink.slice();
    for (let p = 0; p < ink.length; p++) {
        if (!ink[p]) continue;
        if (p % w) mask[p - 1] = 1;
        if (p % w < w - 1) mask[p + 1] = 1;
        if (p >= w) mask[p - w] = 1;
        if (p + w < mask.length) mask[p + w] = 1;
    }

    // 행과 열을 한 번씩 훑는다. 양끝 색이 비슷하고 짧은 방향을 우선해 선과 무늬의 단절을 줄인다.
    const scores = new Float32Array(w * h);
    function interpolate(rows: boolean) {
        const count = rows ? h : w;
        const length = rows ? w : h;
        const stride = rows ? 1 : w;
        for (let n = 0; n < count; n++) {
            const base = rows ? n * w : n;
            let end = 0;
            while (end < length) {
                if (!mask[base + end * stride]) {
                    end++;
                    continue;
                }
                const start = end;
                while (end < length && mask[base + end * stride]) end++;
                const a = rows ? bg.pixel(x + start - 1, y + n) : bg.pixel(x + n, y + start - 1);
                const b = rows ? bg.pixel(x + end, y + n) : bg.pixel(x + n, y + end);
                const score = 1 / ((end - start) * (8 + distance(a, b)));
                for (let i = start; i < end; i++) {
                    const p = base + i * stride;
                    const t = (i - start + 1) / (end - start + 1);
                    for (let k = 0; k < 3; k++) {
                        const value = a[k] * (1 - t) + b[k] * t;
                        const j = 4 * p + k;
                        pixels[j] = (pixels[j] * scores[p] + value * score) / (scores[p] + score);
                    }
                    scores[p] = score;
                }
            }
        }
    }
    interpolate(true);
    interpolate(false);
    ctx.putImageData(patch, x, y);

    // 보간이 끊어 놓은 동일한 선분만 상자 안에서 복원한다. 식자는 이 처리 뒤에 이뤄진다.
    if (crossing) {
        const { a, b, width } = crossing;
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, w, h);
        ctx.clip();
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.lineWidth = width;
        ctx.strokeStyle = "rgb(" + a.color.join(",") + ")";
        ctx.stroke();
        ctx.restore();
    }
}

/** 대각선 효과음도 주변 자막의 기준점으로는 쓸 수 있다. 이 상자 안의 원화는 지우지 않는다. */
function artworkBounds(region: ImageRegion, width: number, height: number): Box | null {
    const points = region.polygon;
    if (points.length !== 4 || points.some(([x, y]) => !Number.isFinite(x) || !Number.isFinite(y)
        || x < 0 || x > width || y < 0 || y > height)) return null;
    const x = Math.floor(Math.min(...points.map(p => p[0])));
    const y = Math.floor(Math.min(...points.map(p => p[1])));
    const w = Math.ceil(Math.max(...points.map(p => p[0]))) - x;
    const h = Math.ceil(Math.max(...points.map(p => p[1]))) - y;
    return w > 0 && h > 0 ? { x, y, w, h } : null;
}

/** 색이 서서히 변하는 여백만 허용한다. 투명 픽셀이나 망점·선화가 있으면 원색을 보존한다. */
function captionColor(ctx: Context, box: Box): string | null {
    const { x, y, w, h } = box;
    const pixels = ctx.getImageData(x, y, w, h).data;
    for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i + 3] !== 255) return null;
        for (let channel = 0; channel < 3; channel++) {
            const j = i + channel;
            if (Math.abs(pixels[j] - pixels[channel]) > 32
                || (i % (4 * w) && Math.abs(pixels[j] - pixels[j - 4]) > 8)
                || (i >= 4 * w && Math.abs(pixels[j] - pixels[j - 4 * w]) > 8)) return null;
        }
    }
    return pixels[0] * 0.299 + pixels[1] * 0.587 + pixels[2] * 0.114 < 140 ? "#fff" : "#111";
}

/** 원본 근처의 빈 곳에만 외곽선 자막을 놓는다. 안전한 위치가 없으면 목록을 위해 보류한다. */
function caption(ctx: Context, box: Box, text: string, language: string, blocked: Box[]) {
    if (text.length > 120) return null;
    const maxWidth = Math.min(300, Math.floor(ctx.canvas.width * 0.46));
    const start = Math.min(28, Math.max(14, Math.round(Math.min(box.w, box.h) * 0.45)));
    ctx.save();
    try {
        // 한 글자 효과음도 유지한다. 한 번에 들어가지 않는 문장은 최대 세 줄까지 허용한다.
        for (const size of [start, Math.floor((start + 10) / 2), 10]) {
            const limits = { x: 0, y: 0, w: maxWidth, h: Math.ceil(size * 3.5) };
            const fit = layout(ctx, text, limits, language, undefined, size, true);
            if (!fit || fit.size < 10 || fit.lines.length > 3) continue;
            ctx.font = fit.font;
            const w = Math.ceil(Math.max(...fit.lines.map(line => ctx.measureText(line).width))) + 10;
            const h = Math.ceil(fit.lines.length * fit.size * 1.3) + 8;
            const cx = Math.round(box.x + (box.w - w) / 2);
            const cy = Math.round(box.y + (box.h - h) / 2);
            const left = box.x - w - 5, right = box.x + box.w + 5;
            const top = box.y - h - 5, bottom = box.y + box.h + 5;
            const anchors = [[cx, bottom], [cx, top], [right, cy], [left, cy],
                [right, bottom], [left, bottom], [right, top], [left, top]];

            // 첫 안전 위치만 쓴다. 바탕을 채우지 않고 다른 문장과 겹치지 않도록 예약한다.
            for (const [x, y] of anchors) {
                const area = { x, y, w, h };
                if (x < 0 || y < 0 || x + w > ctx.canvas.width || y + h > ctx.canvas.height
                    || blocked.some(b => overlaps(b, area))) continue;
                const color = captionColor(ctx, area);
                if (!color) continue;
                ctx.beginPath();
                ctx.rect(x, y, w, h);
                ctx.clip();
                ctx.fillStyle = color;
                ctx.strokeStyle = color === "#111" ? "#fff" : "#111";
                ctx.lineJoin = "round";
                ctx.lineWidth = Math.max(2, fit.size / 6);
                fit.lines.forEach((line, i) => {
                    const dy = (i - (fit.lines.length - 1) / 2) * fit.size * 1.3;
                    ctx.strokeText(line, x + w / 2, y + h / 2 + dy);
                    ctx.fillText(line, x + w / 2, y + h / 2 + dy);
                });
                return area;
            }
        }
        return null;
    } finally {
        ctx.restore();
    }
}

/** 실제 글꼴 폭으로 줄을 나누고 이분 탐색으로 들어가는 가장 큰 글꼴을 구한다. */
function layout(
    ctx: Context, text: string, area: Box, language: string, mode?: string, maxSize = 160, keepWords = false,
) {
    const vertical = language !== "en" && area.h > 1.6 * area.w && mode?.startsWith("vertical");
    const maxLine = vertical ? area.h : area.w;
    const limit = vertical ? area.w : area.h;
    // 가로 한국어는 조사와 닫는 부호를 앞말과 붙이고 긴 어절만 아래에서 글자 단위로 푼다.
    const chunks = keepWords && language === "ko" && !vertical
        ? text.trim().split(/(\r?\n|[ \t]+)/u).filter(Boolean).map(word => word === "\r\n" ? "\n" : word)
        : text.trim().split(/(\n|[ \t]+|[a-zA-Z0-9'’-]+)/u).flatMap(part =>
        /^[a-zA-Z0-9'’-]+$/.test(part) && !vertical ? [part] : Array.from(part));
    const family = language === "ja" ? '"Noto Sans JP", "Hiragino Sans"' : '"Noto Sans KR", "Malgun Gothic"';
    let minimum = 5;
    let maximum = Math.min(maxSize, Math.floor(limit / 1.15));
    let fit: { lines: string[]; size: number; font: string } | undefined;
    while (minimum <= maximum) {
        const size = Math.floor((minimum + maximum) / 2);
        ctx.font = "600 " + size + "px " + family + ", sans-serif";
        const lines = [""];
        let used = 0;
        let valid = true;
        // 긴 영문·URL도 한 줄을 초과할 때만 문자 단위로 나눈다.
        const words = chunks.flatMap(chunk => chunk.length > 1 && ctx.measureText(chunk).width > maxLine - 2
            ? Array.from(chunk) : [chunk]);
        for (const chunk of words) {
            const width = vertical ? size * 1.08 : ctx.measureText(chunk).width;
            if (keepWords && chunk !== "\n" && !chunk.trim() && used + width > maxLine - 2) continue;
            if (chunk === "\n" || used + width > maxLine - 2) {
                lines.push("");
                used = 0;
            }
            if (!used && !chunk.trim()) continue;
            if (width > maxLine - 2 || lines.length * size * 1.15 > limit) {
                valid = false;
                break;
            }
            lines[lines.length - 1] += chunk;
            used += width;
        }
        if (valid) {
            fit = { lines, size, font: ctx.font };
            minimum = size + 1;
        } else maximum = size - 1;
    }
    return fit && { ...fit, vertical };
}

/** 원본은 그대로 두고 메모리 캔버스에 식자한다. 읽을 수 없는 영역은 원문을 보존해 편집·목록으로 돌린다. */
export async function composeImage(input: Input) {
    try {
        return await measureImageStep("compose", () => paint(input));
    } catch (error) {
        // 대형 캔버스를 지원하지 않는 기기에서만 한 번 축소한다. 보안·취소 오류는 그대로 전달한다.
        const { width, height, signal } = input;
        signal?.throwIfAborted();
        if (!(error instanceof Error) || (!["CANVAS", "IMAGE_EXPORT"].includes(error.message)
            && error.name !== "InvalidStateError")) throw error;
        const scale = Math.min(8192 / Math.max(width, height), Math.sqrt(12_000_000 / (width * height)));
        if (scale >= 1) throw error;
        const w = Math.floor(width * scale);
        const h = Math.floor(height * scale);
        const regions = input.regions.map(region => ({
            ...region, polygon: region.polygon.map(([x, y]) => [x * w / width, y * h / height]),
        }));
        return measureImageStep("compose", () => paint({ ...input, width: w, height: h, regions }));
    }
}

/** 한 해상도에서 합성하고 성공 여부와 관계없이 캔버스 메모리를 반납한다. */
async function paint({ image, width, height, targetLanguage, regions, signal }: Input) {
    signal?.throwIfAborted();
    if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1
        || width * height > 20_000_000 || Math.max(width, height) > 24_000) throw new Error("IMAGE_SIZE");

    // 글꼴 준비와 원본 디코딩은 호출마다 한 번만 처리한다.
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("CANVAS");
    const painted: string[] = [];
    const skipped: string[] = [];
    try {
        await document.fonts.ready;
        signal?.throwIfAborted();
        ctx.drawImage(image, 0, 0, width, height);
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const entries = [...regions].sort((a, b) => (a.readingOrder ?? 0) - (b.readingOrder ?? 0))
            .map(region => ({
                region,
                box: region.preserveArtwork ? artworkBounds(region, width, height) : bounds(region, width, height),
            }));
        const boxes = entries.flatMap(({ box }) => box ? [box] : []);
        const artwork = entries.flatMap(({ region, box }) => region.preserveArtwork && box ? [box] : []);
        const occupied: Box[] = [];
        const ordinary = regions.filter(r => !r.preserveArtwork);

        // 한국어 세로 묶음과 일반 글자를 같은 캔버스에 처리한다. 별도 전체 페이지 복사나 재인코딩을 하지 않는다.
        let tick = performance.now();
        const groups = targetLanguage === "ko" && ordinary.some(r => r.writingMode === "vertical-rtl")
            ? verticalBlocks(ordinary, width, height) : [];
        const reserved = new Set<string>();
        const review = groups.length ? possibleSymbols(ordinary, groups, ctx) : new Set<string>();

        // 이미 처리한 열은 일반 식자에서 제외한다. 주변 글자가 새로 그린 문구 위로 확장되지 않게 한다.
        for (const group of groups) {
            if (performance.now() - tick > 12) {
                await new Promise(resolve => setTimeout(resolve, 0));
                tick = performance.now();
            }
            signal?.throwIfAborted();
            // 세로 묶음의 복원 여백까지 보호한다. 겹치면 개별 영역 검사로 넘긴다.
            const panel = {
                x: group.x - 10, y: group.y - 10, w: group.r - group.x + 20, h: group.b - group.y + 20,
            };
            const ok = !artwork.some(b => overlaps(b, panel)) && paintVerticalBlock(ctx, group);
            for (const { segment } of group.columns) {
                if (ok) reserved.add(segment.segmentId);
            }
            if (ok) {
                occupied.push({ x: group.x, y: group.y, w: group.r - group.x, h: group.b - group.y });
            }
        }

        // 기호로 보류한 항목과 성공한 묶음도 원래 읽기 순서에 따라 결과에 한 번씩만 기록한다.
        for (const { region, box } of entries) {
            if (performance.now() - tick > 12) {
                await new Promise(resolve => setTimeout(resolve, 0));
                tick = performance.now();
            }
            signal?.throwIfAborted();
            if (reserved.has(region.segmentId)) {
                painted.push(region.segmentId);
                continue;
            }
            const text = region.translatedText?.trim();
            if (!box || region.needsReview || review.has(region.segmentId) || !text || occupied.some(b => overlaps(b, box))) {
                skipped.push(region.segmentId);
                continue;
            }
            // 효과음과 말풍선 밖 문장은 원문 색·배경 복원을 시도하지 않는다.
            if (region.preserveArtwork) {
                const area = caption(ctx, box, text, targetLanguage, [...boxes, ...occupied]);
                if (area) {
                    occupied.push(area);
                    painted.push(region.segmentId);
                } else skipped.push(region.segmentId);
                continue;
            }
            if (artwork.some(b => overlaps(b, box))) {
                skipped.push(region.segmentId);
                continue;
            }
            const bg = background(ctx, box, boxes);
            const area = occupied.some(b => overlaps(b, bg.area)) || artwork.some(b => overlaps(b, bg.area))
                ? box : bg.area;
            const fit = layout(ctx, text, area, targetLanguage, region.writingMode, 160, artwork.length > 0);
            if (!fit) {
                skipped.push(region.segmentId);
                continue;
            }

            // 배치가 가능한 경우에만 원문을 복원하고 어두운 배경에서는 글자색을 반전한다.
            restore(ctx, box, bg);
            const [r, g, b] = bg.color;
            const dark = r * 0.299 + g * 0.587 + b * 0.114 < 140;
            ctx.save();
            ctx.beginPath();
            ctx.rect(area.x, area.y, area.w, area.h);
            ctx.clip();
            ctx.fillStyle = dark ? "#fff" : "#111";
            ctx.strokeStyle = dark ? "#111" : "#fff";
            ctx.lineWidth = Math.max(1, fit.size / 9);
            ctx.lineJoin = "round";
            ctx.font = fit.font;
            const cx = area.x + area.w / 2;
            const cy = area.y + area.h / 2;
            fit.lines.forEach((line, i) => {
                const offset = (i - (fit.lines.length - 1) / 2) * fit.size * 1.15;
                const parts = fit.vertical ? Array.from(line) : [line.trim()];
                parts.forEach((part, j) => {
                    const x = fit.vertical ? cx + (region.writingMode === "vertical-ltr" ? offset : -offset) : cx;
                    const y = cy + (fit.vertical ? (j - (parts.length - 1) / 2) * fit.size * 1.08 : offset);
                    if (!bg.flat) ctx.strokeText(part, x, y);
                    ctx.fillText(part, x, y);
                });
            });
            ctx.restore();
            occupied.push(area);
            painted.push(region.segmentId);
        }

        // CORS와 브라우저 캔버스 한도 오류는 원본 표시를 유지할 수 있도록 호출자에게 돌려준다.
        const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/png"));
        signal?.throwIfAborted();
        if (!blob) throw new Error("IMAGE_EXPORT");
        return { blob, width, height, painted, skipped };
    } finally {
        canvas.width = canvas.height = 0;
    }
}

/** 사용자가 선택한 번역 PNG를 저장하고 다운로드 시작 후 임시 주소를 폐기한다. */
export function downloadImage(blob: Blob, name: string) {
    const anchor = document.createElement("a");
    anchor.href = URL.createObjectURL(blob);
    anchor.download = name;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(anchor.href), 30_000);
}
