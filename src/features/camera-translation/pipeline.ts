import type { CameraLanguagePair, CameraSegment } from "./model";
import { encodeStrip, type CameraPhoto } from "./photo";
import {
    CameraRequestError, recognizeCameraImage, translateCameraSegments, type CameraRequestScope,
} from "@/services/camera-translation/cameraTranslationService";

/** 작업자 수만큼만 외부 요청을 열고 결과는 항상 입력 순서로 돌려준다. */
export async function orderedPool<T, R>(
    items: readonly T[], width: number, signal: AbortSignal, work: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
    const output = new Array<R>(items.length);
    let cursor = 0;
    let stopped = false;

    // 실패한 조각 뒤에 새 요청을 시작하지 않고, 이미 진입한 작업의 정리를 기다린다.
    async function worker() {
        while (!stopped && cursor < items.length) {
            signal.throwIfAborted();
            const i = cursor++;
            try {
                output[i] = await work(items[i], i);
            } catch (failure) {
                stopped = true;
                throw failure;
            }
        }
    }
    const results = await Promise.allSettled(Array.from({ length: Math.min(width, items.length) }, worker));
    signal.throwIfAborted();
    for (const result of results) {
        if (result.status === "rejected") throw result.reason;
    }
    return output;
}

/** 명시적으로 거절된 단기 한도만 한 번 재시도한다. 통신 중 결과가 불명확한 POST는 자동 반복하지 않는다. */
async function limited<T>(signal: AbortSignal, work: () => Promise<T>) {
    signal.throwIfAborted();
    try {
        return await work();
    } catch (error) {
        if (!(error instanceof CameraRequestError) || error.status !== 429
            || !error.retryAfter || error.retryAfter > 60) throw error;
        signal.throwIfAborted();

        // 서버 지정 대기 중에도 취소와 페이지 이탈에 바로 반응한다.
        await new Promise<void>((resolve, reject) => {
            const timer = setTimeout(() => {
                signal.removeEventListener("abort", abort);
                resolve();
            }, error.retryAfter! * 1000);
            function abort() {
                clearTimeout(timer);
                reject(signal.reason);
            }
            signal.addEventListener("abort", abort, { once: true });
        });
        signal.throwIfAborted();
        return work();
    }
}

/** 긴 스크린샷은 조각당 3,072px 이내로 요청한다. 중앙점이 속한 조각만 채택한다. */
export async function readPhoto(photo: CameraPhoto, pair: CameraLanguagePair, scope: CameraRequestScope) {
    const bitmap = await createImageBitmap(photo.blob);
    try {
        const step = bitmap.height <= 3072 ? bitmap.height : 2688;
        const starts = Array.from({ length: Math.ceil(bitmap.height / step) }, (_, i) => i * step);
        const groups = await orderedPool(starts, 2, scope.signal, async (start, index) => {
            const top = Math.max(0, start - 192);
            const end = Math.min(bitmap.height, start + step);
            const height = Math.min(bitmap.height, end + 192) - top;
            const part = await encodeStrip(bitmap, top, height);
            const lines = await limited(scope.signal, () => recognizeCameraImage(part.blob, pair, scope));

            // 세션 내부에서 OCR 엔진이 같은 이름을 돌려주더라도 페이지와 조각 사이에서 섞이지 않는다.
            return lines.flatMap((line, n) => {
                const polygon = line.polygon?.map(([x, y]) => [
                    x * bitmap.width / part.width, top + y * height / part.height,
                ]);
                if (polygon?.length) {
                    const center = polygon.reduce((sum, [, y]) => sum + y, 0) / polygon.length;
                    if (center < start || center >= end) return [];
                }
                const id = starts.length === 1 && /^[a-zA-Z0-9_-]{1,64}$/.test(line.id) ? line.id : "s" + index + "_" + n;
                return [{ ...line, id, polygon }];
            });
        });
        const lines = groups.flat();
        // 일부 엔진이 같은 ID를 반복하면 한 페이지 전체를 다시 번호 매겨 번역이 섞이지 않게 한다.
        if (new Set(lines.map(line => line.id)).size !== lines.length) {
            return lines.map((line, i) => ({ ...line, id: "line_" + i }));
        }
        return lines;
    } finally {
        bitmap.close();
    }
}

/** 긴 문장도 누락하지 않도록 분할하고, 앞 문맥까지 포함해 요청당 12건·4,000 코드포인트를 지킨다. */
export function planBatches(lines: CameraSegment[], previous = "") {
    const batches: CameraSegment[][] = [];
    const owners = new Map<string, string[]>();
    const reserved = new Set(lines.map(line => line.id));
    let serial = 0;
    let count = 0;
    for (const line of lines) {
        const points = Array.from(line.text.trim());
        const ids: string[] = [];
        for (let offset = 0; offset < points.length; offset += 500) {
            const text = points.slice(offset, offset + 500).join("").trim();
            if (!text) continue;
            const context = Array.from(previous).slice(-120).join("").trim() || undefined;
            const size = Array.from(text).length + Array.from(context ?? "").length;
            if (!batches.length || batches[batches.length - 1].length >= 12 || count + size > 4000) {
                batches.push([]);
                count = 0;
            }

            // 인접 원문만 전달한다. 응답 ID는 원래 줄과 조각 순서를 복원할 때만 사용한다.
            let id = line.id;
            if (points.length > 500) {
                do { id = "part_" + serial++; } while (reserved.has(id));
            }
            batches[batches.length - 1].push({ id, text, context });
            ids.push(id);
            count += size;
            previous = text;
        }
        owners.set(line.id, ids);
    }
    return { batches, owners };
}

/** 일부 요청이 실패해도 성공한 문장은 보존한다. 실패한 부분은 사용자가 다시 선택할 수 있다. */
export async function translateLines(
    lines: CameraSegment[], previous: string, pair: CameraLanguagePair, scope: CameraRequestScope,
) {
    const { batches, owners } = planBatches(lines, previous);
    const responses = await orderedPool(batches, 2, scope.signal, async batch => {
        try {
            return await limited(scope.signal, () => translateCameraSegments(batch, pair, scope));
        } catch (error) {
            scope.signal.throwIfAborted();
            if (error instanceof CameraRequestError && [401, 403, 429].includes(error.status)) throw error;
            return [];
        }
    });

    // 중간 조각이 실패한 번역을 완성된 문장으로 저장하지 않는다.
    const byId = new Map(responses.flat().map(line => [line.id, line.translatedText]));
    return lines.map(({ id }) => {
        const parts = owners.get(id)?.map(key => byId.get(key));
        return { id, text: parts?.length && parts.every(Boolean) ? parts.join(" ") : null };
    });
}
