import { composeImage } from "@/features/image-composition/compose";
import { paintVerticalBlock, possibleSymbols, verticalBlocks } from "./verticalBlocks";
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
        const input = { image, width, height, targetLanguage, regions, signal };
        if (targetLanguage !== "ko" || width * height > 12_000_000 || typeof createImageBitmap !== "function") {
            return composeImage(input);
        }
        const blocks = verticalBlocks(regions, width, height);
        if (!blocks.length) return composeImage(input);

        // 세로 묶음은 원문과 테두리를 구별한 뒤 합성한다. 미검토 나머지는 공통 경로에 맡긴다.
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) return composeImage(input);
        let prepared: ImageBitmap;
        const painted = new Set<string>();
        let review: Set<string>;
        try {
            ctx.drawImage(image, 0, 0);
            review = possibleSymbols(regions, blocks, ctx);
            for (const block of blocks) {
                signal.throwIfAborted();
                if (paintVerticalBlock(ctx, block)) {
                    block.columns.forEach(({ segment }) => painted.add(segment.segmentId));
                }
                await new Promise(resolve => setTimeout(resolve, 0));
            }
            if (!painted.size) return composeImage(input);
            prepared = await createImageBitmap(canvas);
        } catch (error) {
            signal.throwIfAborted();
            if (error instanceof DOMException && error.name === "SecurityError") throw error;
            return composeImage(input);
        } finally {
            canvas.width = canvas.height = 0;
        }

        // 기호 후보는 원본으로 남기며, 그룹의 개별 ID와 검토 상태를 보존한다.
        try {
            const rest = regions.map(r => painted.has(r.segmentId) || review.has(r.segmentId)
                ? { ...r, needsReview: true } : r);
            const result = await composeImage({ ...input, image: prepared, regions: rest });
            return {
                ...result,
                painted: [...painted, ...result.painted],
                skipped: result.skipped.filter(id => !painted.has(id)),
            };
        } finally {
            prepared.close();
        }
    });

    // 한 장의 실패로 다음 이미지 처리가 막히지 않도록 대기열만 복구한다.
    queued = task.then(() => undefined, () => undefined);
    return task;
}
