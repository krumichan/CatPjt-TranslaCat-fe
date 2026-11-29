const MAX_EDGE = 3_072;
const MAX_BYTES = 8 * 1_024 * 1_024;

export type CameraPhoto = { blob: Blob; width: number; height: number };

/** 원본 메타데이터를 보내지 않고 BE가 받는 크기와 포맷으로 픽셀을 인코딩한다. */
async function encodePhoto(
    source: CanvasImageSource,
    width: number,
    height: number,
    preferPng: boolean,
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
    context.drawImage(source, 0, 0, canvas.width, canvas.height);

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
    const bitmap = await createImageBitmap(file);
    try {
        return await encodePhoto(bitmap, bitmap.width, bitmap.height, file.type === "image/png");
    } finally {
        bitmap.close();
    }
}

/** 사용자가 촬영 버튼을 누른 프레임 하나를 가져온다. */
export function captureCameraPhoto(video: HTMLVideoElement): Promise<CameraPhoto> {
    return encodePhoto(video, video.videoWidth, video.videoHeight, false);
}
