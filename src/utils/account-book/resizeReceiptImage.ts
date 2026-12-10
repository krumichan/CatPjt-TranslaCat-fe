import { getReceiptImageDimensions, RECEIPT_IMAGE_MAX_EDGE } from "./receiptImageDimensions";
import { normalizeReceiptImageFileName } from "./receiptImageFileName";

type ResizeReceiptImageOptions = {
    maxEdge?: number;
    quality?: number;
    maxSize?: number;
};

const DEFAULT_QUALITY = 0.9;
const DEFAULT_MAX_SIZE = 5 * 1024 * 1024;

export async function resizeReceiptImage(
    file: File,
    options: ResizeReceiptImageOptions = {}
): Promise<File> {
    const maxEdge = options.maxEdge ?? RECEIPT_IMAGE_MAX_EDGE;
    const quality = options.quality ?? DEFAULT_QUALITY;
    const maxSize = options.maxSize ?? DEFAULT_MAX_SIZE;

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
        throw new Error("Unsupported receipt image format.");
    }

    const image = await loadImage(file);

    // 작은 글자·포인트 보존을 위해 전송 한도 안의 원본은 기본으로 유지한다.
    // maxEdge를 명시한 경우에는 파일 용량과 관계없이 요청한 화소 상한을 적용한다.
    const { width, height } = getReceiptImageDimensions(
        image.naturalWidth,
        image.naturalHeight,
        maxEdge
    );
    const needsResize = options.maxEdge !== undefined
        && (width !== image.naturalWidth || height !== image.naturalHeight);
    if (!needsResize && file.size <= maxSize) {
        const name = normalizeReceiptImageFileName(file.name, file.type);
        return name === file.name ? file : new File([file], name, { type: file.type, lastModified: file.lastModified });
    }

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext("2d");

    if (!context) {
        throw new Error("Failed to prepare receipt image.");
    }

    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);

    // 흰 배경에 원본을 합성한 뒤 JPEG로 인코딩한다. 확보한 첫 결과는 추가 압축이 실패해도 사용할 수 있다.
    const blob = await canvasToBlob(canvas, "image/jpeg", quality);

    if (!blob) {
        throw new Error("Failed to prepare receipt image.");
    }

    if (blob.size > maxSize) {
        const lowerQualityBlob = await canvasToBlob(canvas, "image/jpeg", 0.65);

        if (lowerQualityBlob) {
            return toReceiptImageFile(file, lowerQualityBlob);
        }
    }

    return toReceiptImageFile(file, blob);
}

// 파일을 임시 URL로 디코딩한다. 성공과 실패 모두에서 임시 URL을 해제한 뒤 호출을 완료한다.
function loadImage(file: File): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
        const image = new Image();
        const objectUrl = URL.createObjectURL(file);

        // src를 설정하기 전에 처리기를 등록해 즉시 완료되는 디코딩 결과도 놓치지 않는다.
        image.onload = () => {
            URL.revokeObjectURL(objectUrl);
            resolve(image);
        };

        image.onerror = () => {
            URL.revokeObjectURL(objectUrl);
            reject(new Error("Failed to load receipt image."));
        };

        image.src = objectUrl;
    });
}

// 캔버스 인코딩의 비동기 결과를 반환한다. 인코더가 파일을 만들 수 없으면 null이 전달된다.
function canvasToBlob(
    canvas: HTMLCanvasElement,
    type: string,
    quality: number
): Promise<Blob | null> {
    return new Promise((resolve) => {
        canvas.toBlob(resolve, type, quality);
    });
}

// 원본의 이름 앞부분을 보존하고 인코딩된 JPEG 바이트를 업로드할 새 File로 구성한다.
function toReceiptImageFile(originalFile: File, blob: Blob): File {
    const filename = originalFile.name.replace(/\.[^.]+$/, "") || "receipt";

    return new File([blob], `${filename}.jpg`, {
        type: "image/jpeg",
        lastModified: Date.now(),
    });
}
