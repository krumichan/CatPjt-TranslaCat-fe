import { composeImage } from "@/features/image-composition/compose";
import { verticalBlocks } from "@/features/image-composition/verticalBlocks";
import type { ImageLanguage, ImageSegment } from "./model";

import { artRegions } from "./artwork";

// 긴 원본의 캔버스와 PNG 인코더가 여러 장 동시에 메모리를 점유하지 않게 한다.
let queued = Promise.resolve();

// 원본 세로 열의 예상 위치에서 분리된 왼쪽 아래 모서리 획만 인정한다.
function closingCorner(image: HTMLImageElement, box: QuoteColumn, position: number, count: number) {
    const pitch = (box.b - box.y) / count;
    const width = box.r - box.x;
    if (pitch < 14 || pitch > 160 || width > 3 * pitch) return false;

    // 인용어 바로 아래의 좁은 띠만 읽는다. 주변 글자와 붙은 획은 판정하지 않는다.
    const canvas = document.createElement("canvas");
    const w = canvas.width = Math.ceil(width * 0.68);
    const h = canvas.height = Math.ceil(pitch * 0.86);
    const top = Math.floor(box.y + position * pitch - h / 2);
    const ctx = canvas.getContext("2d");
    if (!ctx || top < box.y || top + h > box.b) return false;
    ctx.drawImage(image, box.x, top, w, h, 0, 0, w, h);
    const { data } = ctx.getImageData(0, 0, w, h);

    // 검은 연결 성분을 한 번씩만 훑고 떨어진 작은 점과 얇은 가로선은 제외한다.
    const ink = new Uint8Array(w * h);
    for (let i = 0; i < ink.length; i++) {
        const p = i * 4;
        if (data[p + 3] > 240 && Math.max(data[p], data[p + 1], data[p + 2]) < 160) ink[i] = 1;
    }
    const steps = [-w - 1, -w, -w + 1, -1, 1, w - 1, w, w + 1];
    for (let seed = 0; seed < ink.length; seed++) {
        if (!ink[seed]) continue;
        const pixels = [seed];
        ink[seed] = 0;
        let left = w, right = 0, upper = h, lower = 0;
        for (const k of pixels) {
            const x = k % w, y = Math.floor(k / w);
            left = Math.min(left, x);
            right = Math.max(right, x);
            upper = Math.min(upper, y);
            lower = Math.max(lower, y);
            for (const step of steps) {
                const j = k + step;
                if (ink[j] && Math.abs(j % w - x) <= 1) {
                    pixels.push(j);
                    ink[j] = 0;
                }
            }
        }

        // 두 팔이 왼쪽과 아래에 모이고 반대쪽은 비어 있는 ㄴ 모양이어야 한다.
        const dx = right - left, dy = lower - upper;
        if (!left || !upper || right >= w - 1 || lower >= h - 1 || left > width * 0.42
            || dx < pitch * 0.2 || dx > pitch * 0.76 || dy < pitch * 0.16 || dy > pitch * 0.65
            || dx < dy * 0.6 || dx > dy * 2.6) continue;
        let horizontal = 0, vertical = 0, stray = 0;
        for (const k of pixels) {
            const x = (k % w - left) / dx, y = (Math.floor(k / w) - upper) / dy;
            if (x > 0.5 && y >= 0.6) horizontal++;
            if (x <= 0.4 && y < 0.5) vertical++;
            if (x > 0.4 && y < 0.6) stray++;
        }
        if (horizontal >= dx * 0.45 && vertical >= dy * 0.45 && stray <= pixels.length * 0.05) return true;
    }
    return false;
}

type QuoteColumn = ReturnType<typeof verticalBlocks>[number]["columns"][number];

// ASCII 인용은 좌우가 같은 부호다. 서로 다른 종류를 임의로 짝짓지 않는다.
const closingQuotes = new Map([
    ["「", "」"], ["『", "』"], ["“", "”"], ["‘", "’"], ['"', '"'], ["'", "'"],
]);

// 내부 인용 하나의 시작과 끝만 허용한다. 바깥 인용이 뒤에서 닫히거나 중첩되면 손대지 않는다.
function completeQuote(text: string) {
    const close = closingQuotes.get(text[0]);
    if (!close) return false;
    const end = text.indexOf(close, 1);
    return end > 1 && !!text.slice(1, end).trim()
        && !/[「」『』“”‘’"']/u.test(text.slice(1, end) + text.slice(end + 1));
}

/** 같은 세로 묶음 안에서 한·일 소유격 경계가 일치하는 자동 식자만 보정한다. */
export function quotedWebtoonRegions(
    regions: ImageSegment[], width: number, height: number,
    confirm: (box: QuoteColumn, position: number, count: number) => boolean,
) {
    if (!regions.some(r => closingQuotes.has(r.translatedText?.[0] ?? ""))) return regions;
    const corrected = new Map<string, string>();
    for (const { columns } of verticalBlocks(regions, width, height)) {
        if (columns.some(c => c.segment.edited || c.segment.needsReview)) continue;
        const first = columns[0];
        const { sourceText = "", translatedText, segmentId } = first.segment;
        const source = /^「([一-龯ァ-ヺー]{1,12})(」?)の([一-龯ァ-ヺー]{1,12})[はがを]$/u.exec(sourceText);
        const opening = translatedText?.[0] ?? "";
        const close = closingQuotes.get(opening);
        const target = /^([가-힣]+)의 ([가-힣]+[,，]?)$/u.exec(translatedText?.slice(1) ?? "");
        if (!source || !close || !target || target[1].includes("의")) continue;

        // 같은 설명 안의 두 번째 인용이 양쪽에서 모두 완결된 경우만 허용한다.
        const rest = columns.slice(1);
        const japanese = rest.map(c => c.segment.sourceText ?? "").join("");
        const korean = rest.map(c => c.segment.translatedText).join(" ");
        if (!japanese.startsWith("、「") || !completeQuote(japanese.slice(1)) || !completeQuote(korean)) continue;

        // 인식문에서도 닫는 부호가 빠졌으면 원본의 획으로 독립 확인한다.
        if (!source[2] && !confirm(first, source[1].length + 0.5, sourceText.length)) continue;
        corrected.set(segmentId, opening + target[1] + close + "의 " + target[2]);
    }
    if (!corrected.size) return regions;
    return regions.map(r => corrected.has(r.segmentId)
        ? { ...r, translatedText: corrected.get(r.segmentId)! } : r);
}

/** 수정한 구간만 검토 완료로 바꾸고 빈 입력은 원본을 그대로 남긴다. */
export function webtoonRegions(segments: ImageSegment[], changes: ReadonlyMap<string, string>) {
    return segments.map((segment) => {
        const text = changes.get(segment.segmentId);
        if (text === undefined) return segment;
        return { ...segment, edited: true, translatedText: text.trim() || null, needsReview: false };
    });
}

// 잘림 표식이 없는 구 계약에서는 하단의 가로 충격음과 두 종류의 겹침 근거를 모두 요구한다.
function bottomCaption(regions: ImageSegment[], width: number, height: number) {
    const last = regions[regions.length - 1];
    if (!last || last.needsReview || last.writingMode !== "horizontal-ltr"
        || last.readingOrder !== regions.length - 1 || last.polygon.length !== 4
        || !/^[ガギグゲゴダヂヅデドバビブベボ][カキクケコタチツテト][ンッ]$/u.test(last.sourceText ?? "")
        || regions.some((line, i) => i < regions.length - 1 && line.segmentId === last.segmentId)) {
        return undefined;
    }

    // 사방이 잘린 말풍선, 기울어진 대사, 오른쪽 끝에 닿은 글자는 기존 식자 대상으로 남긴다.
    const [[x, y], [r, top], [right, bottom], [left, b]] = last.polygon;
    const side = Math.min(width, height);
    const area = (r - x) * (b - y);
    if (!(0 < x && x === left && r === right && r < width && y > 0 && y === top
        && b === height && bottom === b && b - y >= side * 0.1 && r - x >= side * 0.3
        && r - x >= 1.6 * (b - y) && r - x <= 4.5 * (b - y))) return undefined;

    // 판독기의 공간 조건 중 독립된 미세 글자와 가장자리에 걸친 가타카나가 함께 있을 때만 분리한다.
    let inside = false;
    let border = false;
    for (const row of regions.slice(0, -1)) {
        if (row.polygon.length !== 4) return undefined;
        const xs = row.polygon.map(p => p[0]);
        const ys = row.polygon.map(p => p[1]);
        const l = Math.min(...xs), t = Math.min(...ys), u = Math.max(...xs), v = Math.max(...ys);
        const overlap = Math.max(0, Math.min(u, r) - Math.max(x, l))
            * Math.max(0, Math.min(v, b) - Math.max(y, t));
        if (!overlap) continue;
        if (row.needsReview || row.writingMode !== "horizontal-ltr") return undefined;

        if (!inside && x < l && u < r && y < t && v < b && overlap < 0.001 * area
            && Math.max(u - l, v - t) < 0.08 * (b - y) && /^[一-鿿]$/u.test(row.sourceText ?? "")) {
            inside = true;
        } else if (!border && overlap <= 0.025 * area && overlap <= 0.15 * (u - l) * (v - t)
            && /^[ァ-ヺー]{2,5}$/u.test(row.sourceText ?? "")) {
            border = true;
        } else {
            return undefined;
        }
    }
    return inside && border ? last : undefined;
}

/** 원본 좌표계를 유지하며 화면을 벗어난 작업은 차례가 와도 합성하지 않는다. */
export function renderWebtoonPage(
    image: HTMLImageElement,
    width: number,
    height: number,
    targetLanguage: ImageLanguage,
    regions: ImageSegment[],
    signal: AbortSignal,
) {
    const task = queued.then(async () => {
        signal.throwIfAborted();
        await image.decode();
        signal.throwIfAborted();

        // 다른 원본의 좌표가 적용되는 것을 막고 전체 텍스트를 공통 식자기로 넘긴다.
        if (image.naturalWidth !== width || image.naturalHeight !== height) {
            throw new Error("IMAGE_DIMENSION_MISMATCH");
        }
        // 새 자막은 말풍선 판단, 배치와 원화 복원에서 제외한다. 원래 배열과 저장된 행 번호는 그대로 둔다.
        const bottom = targetLanguage === "ko" ? bottomCaption(regions, width, height) : undefined;
        const body = bottom ? regions.slice(0, -1) : regions;
        const display = targetLanguage === "ko"
            ? quotedWebtoonRegions(body, width, height, (box, pos, count) => closingCorner(image, box, pos, count))
            : body;
        const marked = artRegions(image, display);
        const result = await composeImage({
            image, width, height, targetLanguage, regions: marked, signal,
        });

        // 검토·잡음은 제외하고 여백 부족으로 보류된 번역만 화면에서 확인할 수 있게 한다.
        const skipped = new Set(result.skipped);
        const captions = marked.filter(line =>
            "preserveArtwork" in line && line.preserveArtwork && !line.needsReview && line.translatedText?.trim()
            && skipped.has(line.segmentId),
        ).map(line => line.segmentId);
        if (!bottom) return { ...result, captions };

        // 기존 화면 자막과 PNG 하단 여백에만 반영한다. 비운 번역은 다시 표시하지 않는다.
        if (bottom.translatedText?.trim()) captions.push(bottom.segmentId);
        return { ...result, skipped: [...result.skipped, bottom.segmentId], captions };
    });

    // 한 장의 실패로 다음 이미지 처리가 막히지 않도록 대기열만 복구한다.
    queued = task.then(() => undefined, () => undefined);
    return task;
}
