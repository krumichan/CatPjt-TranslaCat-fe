import type { ImageSegment } from "./model";

type Caption = { source: string; target: string; y: number };
type Context = CanvasRenderingContext2D;

// 수동 편집과 별도 영문은 보존한다. 큰 효과음 내부에서 자동 반복된 영문 한 글자만 중복 표시하지 않는다.
function duplicateMark(line: ImageSegment, segments: ImageSegment[]) {
    const target = line.translatedText?.trim();
    if (("edited" in line && line.edited === true) || !target
        || !/^[A-Z]$/.test(target) || line.sourceText.trim() !== target
        || line.polygon.length !== 4) return false;
    return segments.some(other => {
        if (!/^[ァ-ヺー]{2,7}$/.test(other.sourceText.trim()) || other.polygon.length !== 4) return false;
        const xs = other.polygon.map(p => p[0]);
        const ys = other.polygon.map(p => p[1]);
        if (new Set(xs).size !== 2 || new Set(ys).size !== 2) return false;
        return line.polygon.every(([x, y]) => x > Math.min(...xs) && x < Math.max(...xs)
            && y > Math.min(...ys) && y < Math.max(...ys));
    });
}

/** 저장과 화면에서 같은 자막을 사용한다. 수동 수정 후 공간이 없어진 구간도 남긴다. */
export function heldTranslations(segments: ImageSegment[], captions: string[], skipped: string[]) {
    const marked = new Set(captions);
    const omitted = new Set(skipped);
    return segments.filter(line => {
        const manual = "edited" in line && line.edited === true && omitted.has(line.segmentId);
        return (marked.has(line.segmentId) || manual) && !line.needsReview && line.translatedText?.trim()
            && !duplicateMark(line, segments);
    }).map(line => line.segmentId);
}

// 기존 자막으로 확정된 번역만 가져온다. 수동 수정과 빈 번역은 최신 상태를 따른다.
function selectCaptions(segments: ImageSegment[], held: string[]): Caption[] {
    const wanted = new Set(held);
    const rows: Caption[] = [];
    for (const line of segments) {
        const target = line.translatedText?.trim();
        if (!target || line.needsReview || !wanted.delete(line.segmentId)) continue;
        rows.push({
            source: line.sourceText.trim(),
            target,
            y: Math.min(...line.polygon.map(p => p[1])),
        });
    }
    if (wanted.size) throw new Error("STALE_CAPTIONS");
    return rows.sort((a, b) => a.y - b.y);
}

// 번역을 잘라내지 않고 실제 글꼴 폭에 맞춰 줄을 나눈다.
function wrap(ctx: Context, text: string, width: number, font: string) {
    ctx.font = font;
    const lines: string[] = [];
    let line = "";
    for (const ch of text.replace(/\r\n?/g, "\n")) {
        if (ch === "\n") {
            lines.push(line);
            line = "";
            continue;
        }
        if (ctx.measureText(line + ch).width > width) {
            lines.push(line);
            line = "";
            if (ctx.measureText(ch).width > width) throw new Error("CAPTION_WIDTH");
        }
        line += ch;
    }
    lines.push(line);
    return lines;
}

/** 사용자가 저장할 때만 기존 합성본 아래에 원문과 번역을 붙인다. 실패 시 불완전한 PNG를 반환하지 않는다. */
export async function exportWebtoonPng(
    blob: Blob, segments: ImageSegment[], held: string[], signal: AbortSignal,
): Promise<Blob> {
    signal.throwIfAborted();
    if (!held.length) return blob;
    const captions = selectCaptions(segments, held);
    const url = URL.createObjectURL(blob);
    const canvas = document.createElement("canvas");
    try {
        // 축소 합성된 경우에도 저장할 이미지의 실제 해상도와 기존 픽셀을 유지한다.
        const image = new Image();
        image.src = url;
        await image.decode();
        signal.throwIfAborted();
        const width = image.naturalWidth;
        const height = image.naturalHeight;
        const ctx = canvas.getContext("2d");
        if (!ctx || width < 128) throw new Error("CAPTION_SIZE");
        const size = Math.max(12, Math.min(44, Math.round(width / 29)));
        const pad = Math.round(size * 0.88);
        const step = Math.ceil(size * 1.35);
        const split = Math.round(width * 0.42);
        const label = "500 " + Math.round(size * 0.84) + "px sans-serif";
        const value = "bold " + size + "px sans-serif";

        // 전체 높이를 먼저 계산하고 공통 합성기의 크기 제한을 넘으면 중단한다.
        let bottom = height + Math.ceil(size * 0.2);
        const rows = captions.map(({ source, target }) => {
            const left = wrap(ctx, source, split - 2 * pad, label);
            const right = wrap(ctx, target, width - split - 2 * pad, value);
            const top = bottom;
            bottom += Math.max(left.length, right.length) * step + pad;
            if (bottom > 24_000 || bottom * width > 20_000_000) throw new Error("CAPTION_SIZE");
            return { left, right, top, rowHeight: bottom - top };
        });

        // 그림과 겹치지 않는 새 영역에만 구분선과 자막을 그린다.
        canvas.width = width;
        canvas.height = bottom;
        ctx.drawImage(image, 0, 0);
        ctx.fillStyle = "#126b62";
        ctx.fillRect(0, height, width, bottom - height);
        ctx.textBaseline = "middle";
        for (const { left, right, top, rowHeight } of rows) {
            ctx.fillStyle = "#f6faf9";
            ctx.fillRect(0, top, width, rowHeight);
            ctx.fillStyle = "#cddfda";
            ctx.fillRect(0, top, width, 1);
            const y = top + (step + pad) / 2;
            ctx.font = label;
            ctx.fillStyle = "#3c5260";
            left.forEach((line, i) => ctx.fillText(line, pad, y + i * step));
            ctx.fillStyle = "#126b62";
            ctx.fillText("→", split - pad / 2, y);
            ctx.font = value;
            right.forEach((line, i) => ctx.fillText(line, split + pad, y + i * step));
        }

        const result = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/png"));
        signal.throwIfAborted();
        if (!result) throw new Error("CAPTION_ENCODE");
        return result;
    } finally {
        URL.revokeObjectURL(url);
        canvas.width = canvas.height = 0;
    }
}
