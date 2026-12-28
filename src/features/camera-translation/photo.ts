const MAX_EDGE = 3_072;
const MAX_BYTES = 8 * 1_024 * 1_024;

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

    // 내보낼 이미지의 가장 긴 변을 서버의 제한에 맞춘다.
    const scale = Math.min(1, MAX_EDGE / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("INVALID_IMAGE");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(source, 0, top, width, height, 0, 0, canvas.width, canvas.height);

    // 스크린샷 글자가 흐려지지 않도록 용량이 허용되면 PNG를 유지한다.
    const png = preferPng ? await serializeCanvas(canvas, "image/png") : null;
    const blob = png && png.size <= MAX_BYTES ? png : await serializeCanvas(canvas, "image/jpeg");
    if (!blob?.size || blob.size > MAX_BYTES) throw new Error("INVALID_IMAGE");
    return { blob, width: canvas.width, height: canvas.height };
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
export function captureCameraPhoto(video: HTMLVideoElement): Promise<CameraPhoto> {
    return encodePhoto(video, video.videoWidth, video.videoHeight, false);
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
