const MAX_EDGE = 3_072;
const MAX_BYTES = 8 * 1_024 * 1_024;

// 파일 선택 입력은 제외하고 이 모듈이 직접 만든 촬영 프레임만 재사용한다.
const captured = new WeakSet<Blob>();

export type CameraPhoto = { blob: Blob; width: number; height: number };

/** 원본 메타데이터를 보내지 않고 BE가 받는 크기와 포맷으로 픽셀을 인코딩한다. */
async function encodePhoto(
    source: CanvasImageSource,
    width: number,
    height: number,
    preferPng: boolean,
    top = 0,
): Promise<CameraPhoto> {
    if (width < 1 || height < 1) throw new Error("INVALID_IMAGE");

    // 먼저 원래 크기로 그리고 서버의 변 길이 제한만 맞춘다.
    const edge = Math.max(width, height);
    const scale = Math.min(1, MAX_EDGE / edge);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("INVALID_IMAGE");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(source, 0, top, width, height, 0, 0, canvas.width, canvas.height);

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
    if (typical < 10 || typical > 20) return canvas;

    // 가는 작은 획은 원래 좌표에서 대비만 높인다. 원본 표시와 저장용 파일은 수정하지 않는다.
    if (typical < 13) {
        for (let i = 0; i < pixels.length; i += 4) {
            const low = Math.min(pixels[i], pixels[i + 1], pixels[i + 2]);
            const high = Math.max(pixels[i], pixels[i + 1], pixels[i + 2]);
            const value = 2 * Math.floor((low + high) / 2) - 170;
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
export async function encodeStrip(bitmap: ImageBitmap, top: number, height: number) {
    return encodePhoto(bitmap, bitmap.width, height, true, top);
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
