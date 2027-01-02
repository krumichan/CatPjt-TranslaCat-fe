const MAX_EDGE = 3_072;
const MAX_BYTES = 8 * 1_024 * 1_024;

// 파일 선택 입력은 제외하고 이 모듈이 직접 만든 촬영 프레임만 재사용한다.
const captured = new WeakSet<Blob>();

export type CameraPhoto = { blob: Blob; width: number; height: number; labels?: Label[] };

/** 원본 메타데이터를 보내지 않고 BE가 받는 크기와 포맷으로 픽셀을 인코딩한다. */
async function encodePhoto(
    source: CanvasImageSource,
    width: number,
    height: number,
    preferPng: boolean,
    top = 0,
    japanesePhoto = false,
): Promise<CameraPhoto> {
    if (width < 1 || height < 1) throw new Error("INVALID_IMAGE");

    // 먼저 원래 크기로 그리고 서버의 변 길이 제한만 맞춘다.
    const edge = Math.max(width, height);
    const scale = Math.min(1, (japanesePhoto ? 1600 : MAX_EDGE) / edge);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("INVALID_IMAGE");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(source, 0, top, width, height, 0, 0, canvas.width, canvas.height);

    // 촬영 원본과 표시 좌표는 보존하고 큰 사진의 OCR 입력만 줄인다.
    if (japanesePhoto) {
        const menu = layoutMenu(context, source, width, height);
        const blob = await serializeCanvas(menu?.sheet ?? canvas, "image/jpeg");
        if (!blob?.size || blob.size > MAX_BYTES) throw new Error("INVALID_IMAGE");
        return { blob, width: canvas.width, height: canvas.height, labels: menu?.labels };
    }

    // 스크린샷 글자가 흐려지지 않도록 용량이 허용되면 PNG를 유지한다.
    const output = preferPng && edge <= 640 ? prepareSmallText(canvas, context) : canvas;
    const png = preferPng ? await serializeCanvas(output, "image/png") : null;
    const blob = png && png.size <= MAX_BYTES ? png : await serializeCanvas(canvas, "image/jpeg");
    if (!blob?.size || blob.size > MAX_BYTES) throw new Error("INVALID_IMAGE");
    const encoded = blob === png ? output : canvas;
    return { blob, width: encoded.width, height: encoded.height };
}

/** 작은 안내문에서 밝은 바탕 위로 분리된 글자 행의 높이를 추정한다. 배경과 행을 구별하기 어려우면 원본을 유지한다. */
function prepareSmallText(canvas: HTMLCanvasElement, context: CanvasRenderingContext2D) {
    const { width, height } = canvas;
    const image = context.getImageData(0, 0, width, height);
    const pixels = image.data;
    let white = 0;
    let start = -1;
    const bands: number[] = [];

    // 한 행에서 충분한 밝은 여백이 남은 경우만 센다. 넓은 색 띠는 제외한다.
    for (let y = 0; y <= height; y++) {
        let dark = 0;
        let bright = 0;
        if (y < height) {
            for (let i = y * width * 4; i < (y + 1) * width * 4; i += 4) {
                const low = Math.min(pixels[i], pixels[i + 1], pixels[i + 2]);
                const high = Math.max(pixels[i], pixels[i + 1], pixels[i + 2]);
                if (low >= 224 && high - low < 24) bright++;
                if (high + low < 380) dark++;
            }
        }
        white += bright;
        if (bright >= width * 0.55 && dark >= 3) {
            if (start < 0) start = y;
        } else if (start >= 0) {
            if (y - start >= 5) bands.push(y - start);
            start = -1;
        }
    }
    if (white < width * height * 0.68 || bands.length < 3) return canvas;
    const typical = bands.sort((a, b) => a - b)[Math.floor(bands.length / 2)];
    if (typical < 8 || typical > 20) return canvas;

    // 가는 작은 획은 원래 좌표에서 대비만 높인다. 원본 표시와 저장용 파일은 수정하지 않는다.
    if (typical < 13) {
        for (let i = 0; i < pixels.length; i += 4) {
            const low = Math.min(pixels[i], pixels[i + 1], pixels[i + 2]);
            const high = Math.max(pixels[i], pixels[i + 1], pixels[i + 2]);
            const value = typical < 10 ? 2 * low - 192 : 2 * Math.floor((low + high) / 2) - 170;
            pixels[i] = pixels[i + 1] = pixels[i + 2] = value;
        }
        context.putImageData(image, 0, 0);
        return canvas;
    }

    // 획이 분리된 중간 크기 글자만 확대한다. 인식 결과는 조각 크기로 원본에 역투영한다.
    const large = document.createElement("canvas");
    large.width = width * 2;
    large.height = height * 2;
    const target = large.getContext("2d");
    if (!target) return canvas;
    target.drawImage(canvas, 0, 0, large.width, large.height);
    return large;
}

/** 캔버스 픽셀을 OCR의 파일 입력에 사용할 Blob으로 바꾼다. */
function serializeCanvas(canvas: HTMLCanvasElement, type: string): Promise<Blob | null> {
    return new Promise((resolve) => canvas.toBlob(resolve, type, 0.9));
}

/** 브라우저가 디코딩한 파일의 방향과 치수를 반영한다. */
export async function prepareCameraFile(file: File): Promise<CameraPhoto> {
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 32 * 1024 * 1024) {
        throw new Error("INVALID_IMAGE");
    }
    const bitmap = await createImageBitmap(file);
    try {
        // 표시와 합성은 원본 해상도를 보존한다. 서버에는 아래의 재인코딩된 픽셀만 전달한다.
        if (!bitmap.width || !bitmap.height || bitmap.width * bitmap.height > 20_000_000
            || bitmap.width > 24_000 || bitmap.height > 24_000) throw new Error("INVALID_IMAGE");
        return { blob: file, width: bitmap.width, height: bitmap.height };
    } finally {
        bitmap.close();
    }
}

/** 사용자가 촬영 버튼을 누른 프레임 하나를 가져온다. */
export async function captureCameraPhoto(video: HTMLVideoElement): Promise<CameraPhoto> {
    const frame = await encodePhoto(video, video.videoWidth, video.videoHeight, false);
    captured.add(frame.blob);
    return frame;
}

/** 이미 메타데이터를 제거한 촬영본은 작은 글자 확대가 필요할 때만 다시 그린다. */
export function isPreparedFrame(photo: CameraPhoto) {
    return captured.has(photo.blob) && Math.max(photo.width, photo.height) > 640;
}

/** 경계 양쪽에 겹침을 두고 잘라낸다. 이미지 자체는 서버에 바로 전송하지 않는다. */
export async function encodeStrip(bitmap: ImageBitmap, top: number, height: number, japanesePhoto = false) {
    return encodePhoto(bitmap, bitmap.width, height, true, top, japanesePhoto);
}

// 전체 사진과 달리 재인식은 작은 글자 한 곳만 허용한다. 최대 면적은 RGBA 캔버스 한 장당 1 MiB다.
const FOCUS_MAX_EDGE = 768;
const FOCUS_MAX_PIXELS = 512 * 512;

/** 화면의 버튼과 실제 인코더에 같은 원본 좌표·출력 한도를 적용한다. 확대할 수 없는 영역은 제외한다. */
export function planFocus(photo: CameraPhoto, points?: number[][]) {
    if (points?.length !== 4 || points.some(([x, y]) =>
        !Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > photo.width || y < 0 || y > photo.height)) {
        return null;
    }

    // 여백을 더하기 전에 폭이나 높이가 없는 잘못된 인식 결과를 거른다.
    const xs = points.map(([x]) => x);
    const ys = points.map(([, y]) => y);
    if (Math.max(...xs) <= Math.min(...xs) || Math.max(...ys) <= Math.min(...ys)) return null;

    // 획이 잘리지 않도록 사진 안에서만 여백을 보태고 반올림으로 픽셀 한도를 넘지 않게 한다.
    const left = Math.max(0, Math.floor(Math.min(...xs)) - 3);
    const top = Math.max(0, Math.floor(Math.min(...ys)) - 2);
    const width = Math.min(photo.width, Math.ceil(Math.max(...xs)) + 3) - left;
    const height = Math.min(photo.height, Math.ceil(Math.max(...ys)) + 2) - top;
    const scale = Math.min(4, FOCUS_MAX_EDGE / Math.max(width, height), Math.sqrt(FOCUS_MAX_PIXELS / (width * height)));
    const outputWidth = Math.floor(width * scale);
    const outputHeight = Math.floor(height * scale);
    if (outputWidth <= width || outputHeight <= height) return null;
    return { left, top, width, height, outputWidth, outputHeight };
}

/** 사용자가 요청한 한 영역만 최대 4배로 키운다. 화면과 합성에는 처음 받은 원본 좌표를 쓴다. */
export async function focusPhoto(photo: CameraPhoto, points: number[][]): Promise<Blob> {
    const crop = planFocus(photo, points);
    if (!crop) throw new Error("INVALID_REGION");

    // 원본 파일 이름과 메타데이터는 보내지 않고 지정 영역의 픽셀만 다시 인코딩한다.
    const image = await createImageBitmap(photo.blob, crop.left, crop.top, crop.width, crop.height);
    const canvas = document.createElement("canvas");
    try {
        canvas.width = crop.outputWidth;
        canvas.height = crop.outputHeight;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("INVALID_IMAGE");
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        const blob = await serializeCanvas(canvas, "image/png");
        if (!blob?.size || blob.size > MAX_BYTES) throw new Error("INVALID_IMAGE");
        return blob;
    } finally {
        image.close();
        canvas.width = canvas.height = 0;
    }
}

type Span = { start: number; end: number };
type Column = { x: Span; y: Span; letters: Span[] };
type Label = { column: Column; left: number; top: number; right: number; bottom: number };
type Line = { text: string; polygon?: number[][]; confidence?: number | null; writingMode?: string };

/** 짧은 빈틈만 이어 붙이고 끝점은 포함하지 않는다. */
function spans(count: number, active: (i: number) => boolean, gap: number) {
    const runs: Span[] = [];
    for (let i = 0; i < count; i++) {
        if (!active(i)) continue;
        const prior = runs[runs.length - 1];
        if (prior && i - prior.end <= gap) prior.end = i + 1;
        else runs.push({ start: i, end: i + 1 });
    }
    return runs;
}

/** 밝은 판에서 열 사이와 글자 사이가 모두 비어 있는 긴 세로 열만 고른다. */
function columns(ctx: CanvasRenderingContext2D) {
    const { width, height } = ctx.canvas;
    const pixels = ctx.getImageData(0, 0, width, height).data;
    const ink = new Uint8Array(width * height);
    const light = new Uint16Array(height);
    for (let j = 0; j < ink.length; j++) {
        const i = j * 4;
        const value = (pixels[i] + 2 * pixels[i + 1] + pixels[i + 2]) / 4;
        if (value >= 160) light[Math.floor(j / width)]++;
        if (value < 140) ink[j] = 1;
    }

    // 메뉴판 바깥의 테두리와 배경을 제외하고 세로 투영으로 빈 통로를 찾는다.
    const found: Column[] = [];
    for (const band of spans(height, y => light[y] > width * 0.60, 6)) {
        const h = band.end - band.start;
        if (h < 140 || h > height * 0.65) continue;
        const upper = band.start + 3;
        const lower = band.end - 3;
        const counts = new Uint16Array(width);
        for (let y = upper; y < lower; y++) {
            for (let x = 0; x < width; x++) counts[x] += ink[y * width + x];
        }
        const strips = spans(width, x => counts[x] >= 3, 3);
        const group: Column[] = [];
        for (const [index, x] of strips.entries()) {
            const w = x.end - x.start;
            if (w < 16 || w > 78 || w * 5 > h
                || x.start - (strips[index - 1]?.end ?? 0) < 5
                || (strips[index + 1]?.start ?? width) - x.end < 5) continue;

            // 획이 붙은 열이나 양 끝이 잘린 열은 추측해서 나누지 않는다.
            const letters = spans(lower - upper, row => {
                const offset = (row + upper) * width;
                for (let col = x.start; col < x.end; col++) if (ink[offset + col]) return true;
                return false;
            }, 0).map(({ start, end }) => ({ start: start + upper, end: end + upper }));
            if (letters.length < 5 || letters.length > 14) continue;
            const y = { start: letters[0].start, end: letters[letters.length - 1].end };
            const sizes = letters.map(r => r.end - r.start);
            if (y.start <= upper || y.end >= lower || y.end - y.start < h * 0.68
                || sizes.some(size => size < w * 0.36 || size > w * 1.28)
                || sizes.filter(size => size >= w * 0.67).length < letters.length / 2) continue;
            group.push({ x, y, letters });
        }
        if (group.length >= 3) found.push(...group.reverse());
    }
    return found.length <= 16 ? found : [];
}

/** 획 바깥의 배경을 빼고, 글자 안쪽의 대비는 같은 범위로 맞춘다. */
function drawCell(source: CanvasRenderingContext2D, dest: CanvasRenderingContext2D,
    x: Span, y: Span, left: number, top: number) {
    const w = x.end - x.start;
    const h = y.end - y.start;
    const block = source.getImageData(x.start, y.start, w, h);
    let first = w;
    let last = -1;
    for (let i = 0; i < w * h; i++) {
        const p = i * 4;
        const value = (block.data[p] + 2 * block.data[p + 1] + block.data[p + 2]) / 4;
        if (value < 144) {
            first = Math.min(first, i % w);
            last = Math.max(last, i % w);
        }
        block.data[p] = block.data[p + 1] = block.data[p + 2] = (value - 30) * 255 / (176 - 30);
    }
    if (first > last) return false;

    // 세로 장음처럼 홀로 서 있는 가는 획만 회전한다. 나머지는 원래 방향을 지킨다.
    const tile = document.createElement("canvas");
    tile.width = w;
    tile.height = h;
    const target = tile.getContext("2d");
    if (!target) return false;
    target.putImageData(block, 0, 0);
    const width = last - first + 1;
    const scale = 30 / Math.max(width, h);
    dest.save();
    dest.translate(left + 16, top + 16);
    if (width < w * 0.29 && h > w * 0.7) dest.rotate(-Math.PI / 2);
    dest.drawImage(tile, first, 0, width, h, -width * scale / 2, -h * scale / 2, width * scale, h * scale);
    dest.restore();
    return true;
}

/** 원본 화상 아래 한 요청 안에 보조 행을 넣고 대응표를 보관한다. */
function layoutMenu(ctx: CanvasRenderingContext2D, source: CanvasImageSource, fullWidth: number, fullHeight: number) {
    const { width, height } = ctx.canvas;
    const group = columns(ctx);
    if (!group.length) return null;
    const labels: Label[] = [];
    let left = 16;
    let top = height + 16;
    for (const column of group) {
        const size = column.letters.length * 32;
        if (left + size > width - 16) {
            top += 56;
            left = 16;
        }
        if (left + size > width - 16 || top + 48 > 2400) return null;
        labels.push({ column, left, top, right: left + size, bottom: top + 32 });
        left += size + 64;
    }

    // 글자 간격은 일정하게 하되 행 단위 좌표는 원본에서만 가져온다.
    const sheet = document.createElement("canvas");
    sheet.width = width;
    sheet.height = top + 48;
    const dest = sheet.getContext("2d");
    if (!dest) return null;
    dest.fillStyle = "white";
    dest.fillRect(0, 0, width, sheet.height);
    dest.drawImage(ctx.canvas, 0, 0);
    // 작은 부수는 축소 전 원본에서 가져오되 필요한 열 하나만 메모리에 둔다.
    const strip = document.createElement("canvas");
    const ratio = fullHeight / height;
    for (const label of labels) {
        const { x, y, letters } = label.column;
        const sx = Math.round(x.start * fullWidth / width);
        const sy = Math.round(y.start * ratio);
        strip.width = Math.round(x.end * fullWidth / width) - sx;
        strip.height = Math.round(y.end * ratio) - sy;
        const crop = strip.getContext("2d", { willReadFrequently: true });
        if (!crop) return null;
        crop.drawImage(source, -sx, -sy);
        for (const [i, letter] of letters.entries()) {
            const range = { start: Math.round(letter.start * ratio) - sy, end: Math.round(letter.end * ratio) - sy };
            if (!drawCell(crop, dest, { start: 0, end: strip.width }, range, label.left + 32 * i, label.top)) return null;
        }
    }
    return { sheet, labels };
}

/** 한 열을 온전히 읽은 단일 보조 결과만 해당 열 안의 원문과 교체한다. */
export function restoreMenu<T extends Line>(rows: T[], height: number, labels: Label[]) {
    const body: T[] = [];
    const extras = new Map<Label, T[]>();
    for (const row of rows) {
        if (!row.polygon?.length) throw new Error("INVALID_REGION");
        const xs = row.polygon.map(p => p[0]);
        const ys = row.polygon.map(p => p[1]);
        const x = (Math.min(...xs) + Math.max(...xs)) / 2;
        const y = (Math.min(...ys) + Math.max(...ys)) / 2;
        if (y < height) {
            body.push(row);
            continue;
        }
        const label = labels.find(r => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom);
        if (label) extras.set(label, [...(extras.get(label) ?? []), row]);
    }

    // 수평 문장이나 이미 제대로 읽힌 열을 손상하지 않는다. 새 행을 따로 발신하지 않는다.
    for (const [label, matches] of extras) {
        const { x, y, letters } = label.column;
        const row = matches[0];
        const text = row.text.replace(/\s/g, "");
        if (matches.length !== 1 || Array.from(text).length !== letters.length
            || !/^[\p{Script=Han}ぁ-んァ-ヶー]+$/u.test(text) || !/[ぁ-んァ-ヶ]/.test(text)
            || (row.confidence != null && row.confidence < 0.85)) continue;
        const positions = body.flatMap(({ polygon }, i) => {
            const xs = polygon!.map(p => p[0]);
            const ys = polygon!.map(p => p[1]);
            const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
            const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
            return cx >= x.start && cx <= x.end && cy >= y.start && cy <= y.end
                && Math.max(...xs) - Math.min(...xs) < (x.end - x.start) * 1.75
                && Math.min(...ys) >= y.start - 14 && Math.max(...ys) <= y.end + 14 ? [i] : [];
        });
        if (!positions.length || positions.some(i => {
            const prior = body[i].text.replace(/\s/g, "");
            return prior === text || /[０-９0-9]{2}|[a-zA-Z]{2}|[￥¥円]/.test(prior);
        })) continue;
        const first = positions[0];
        const original = body[first];
        if (positions.length === 1 && Array.from(original.text.replace(/\s/g, "")).length === letters.length
            && /^[\p{Script=Han}ぁ-んァ-ヶー]+$/u.test(original.text)) continue;
        if (positions.length === 1 && original.confidence != null
            && (row.confidence ?? 0) <= original.confidence) continue;
        body[first] = { ...original, text, confidence: row.confidence, writingMode: "vertical-rtl",
            polygon: [[x.start, y.start], [x.end, y.start], [x.end, y.end], [x.start, y.end]] };
        for (const i of positions.slice(1).reverse()) body.splice(i, 1);
    }
    return body;
}
