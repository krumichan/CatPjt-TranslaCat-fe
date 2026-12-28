import { composeImage } from "@/features/image-composition/compose";
import type { ImageLanguage, ImageSegment } from "./model";

// 긴 원본의 캔버스와 PNG 인코더가 여러 장 동시에 메모리를 점유하지 않게 한다.
let queued = Promise.resolve();

/** 수정한 구간만 검토 완료로 바꾸고 빈 입력은 원본을 그대로 남긴다. */
export function webtoonRegions(segments: ImageSegment[], changes: ReadonlyMap<string, string>) {
    return segments.map((segment) => {
        const text = changes.get(segment.segmentId);
        if (text === undefined) return segment;
        return { ...segment, edited: true, translatedText: text.trim() || null, needsReview: false };
    });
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
        return composeImage({ image, width, height, targetLanguage, regions, signal });
    });

    // 한 장의 실패로 다음 이미지 처리가 막히지 않도록 대기열만 복구한다.
    queued = task.then(() => undefined, () => undefined);
    return task;
}
