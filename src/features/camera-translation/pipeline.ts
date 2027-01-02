import type { CameraLanguagePair, CameraSegment } from "./model";
import { encodeStrip, isPreparedFrame, restoreMenu, type CameraPhoto } from "./photo";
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

/** 192px씩 양쪽을 겹치되 마지막 몇 줄만을 위한 별도 요청을 피한다. */
function stripRanges(height: number) {
    const step = 3072 - 2 * 192;
    const count = Math.max(1, Math.ceil((height - 384) / step));
    return Array.from({ length: count }, (_, i) => {
        const start = i === 0 ? 0 : i * step + 192;
        const end = i === count - 1 ? height : (i + 1) * step + 192;
        const top = Math.max(0, start - 192);
        return { start, end, top, height: Math.min(height, end + 192) - top };
    });
}

/** 조각의 공통 좌표에서 같은 행인지 판단할 외곽과 중앙점을 구한다. */
function lineBox(line: CameraSegment) {
    if (!line.polygon?.length) return null;
    const xs = line.polygon.map(([x]) => x);
    const ys = line.polygon.map(([, y]) => y);
    return {
        left: Math.min(...xs), right: Math.max(...xs),
        top: Math.min(...ys), bottom: Math.max(...ys),
        center: ys.reduce((sum, y) => sum + y, 0) / ys.length,
    };
}

/** 이웃 조각만 비교한다. 같은 문구라도 다른 위치에 있으면 보존한다. */
function joinStrips(groups: CameraSegment[][], ranges: ReturnType<typeof stripRanges>) {
    const boxes = groups.map(group => group.map(lineBox));
    return groups.flatMap((group, i) => group.filter((_, n) => {
        const box = boxes[i][n];
        if (!box) return true;

        // 각 조각의 중앙 구역은 기존 판독 순서를 그대로 따른다.
        const { start, end } = ranges[i];
        const inside = box.center >= start && box.center < end;
        const side = box.center < start + 192 ? i - 1 : i + 1;
        const edge = side < i ? start : end;
        if (!groups[side] || Math.abs(box.center - edge) >= 192) return inside;

        // 경계 바깥에서 잘린 행을 추측해 추가하지 않는다. 상대편이 놓친 온전한 행만 살린다.
        if (!inside && (box.top <= edge - 190 || box.bottom >= edge + 190)) return false;
        for (const other of boxes[side]) {
            if (!other || Math.abs(other.center - edge) >= 192) continue;
            const owned = other.center >= ranges[side].start && other.center < ranges[side].end;
            if (!owned && (other.top <= edge - 190 || other.bottom >= edge + 190)) continue;

            const width = Math.min(box.right, other.right) - Math.max(box.left, other.left);
            const height = Math.min(box.bottom, other.bottom) - Math.max(box.top, other.top);
            // 약한 겹침은 다른 행일 수 있으므로 지우지 않는다. 판독 오차는 위치로 구분한다.
            if (width <= 0 || height <= 0
                || width < 0.8 * Math.max(box.right - box.left, other.right - other.left)
                || height < 0.6 * Math.max(box.bottom - box.top, other.bottom - other.top)) continue;

            // 두 조각이 모두 자기 행으로 보거나 모두 놓치면 위 조각을 남긴다.
            if (inside === owned ? i > side : !inside) return false;
        }
        return true;
    }));
}

/** 분할 수를 늘리지 않는 범위에서 문장 끝과 단어 경계를 우선한다. */
function nextBreak(points: string[], offset: number) {
    const limit = offset + 500;
    if (limit >= points.length) return points.length;

    // 남은 조각의 용량을 초과하면 원래 한도에서 자른다.
    const slots = Math.ceil((points.length - offset) / 500);
    const floor = Math.max(offset + 400, points.length - (slots - 1) * 500);
    let word: number | undefined;
    for (let i = limit; i >= floor; i--) {
        if (/[。！？!?]/u.test(points[i - 1])
            || (points[i - 1] === "." && /\s/u.test(points[i]))) return i;
        if (word === undefined && /\s/u.test(points[i])) word = i;
    }
    return word ?? limit;
}

/** 촬영본은 직접 읽고 파일 입력은 메타데이터를 제거한 뒤 조각별 좌표를 복원한다. */
export async function readPhoto(photo: CameraPhoto, pair: CameraLanguagePair, scope: CameraRequestScope) {
    // 긴 화면과 PNG에는 사진 축소를 적용하지 않는다. 같은 파일의 표시용 원본은 건드리지 않는다.
    const long = Math.max(photo.width, photo.height);
    const japanesePhoto = pair.sourceLanguage === "ja" && photo.blob.type === "image/jpeg"
        && long >= 2000 && long <= 4800 && long <= 1.9 * Math.min(photo.width, photo.height);
    if (!japanesePhoto && isPreparedFrame(photo)) {
        const rows = await limited(scope.signal, () => recognizeCameraImage(photo.blob, pair, scope));
        return uniqueLines(rows.map((line, n) => ({
            ...line, id: /^[a-zA-Z0-9_-]{1,64}$/.test(line.id) ? line.id : "s0_" + n,
        })));
    }
    const bitmap = await createImageBitmap(photo.blob);
    try {
        const ranges = japanesePhoto ? [{ top: 0, height: bitmap.height, start: 0, end: bitmap.height }]
            : stripRanges(bitmap.height);
        const groups = await orderedPool(ranges, 2, scope.signal, async ({ top, height }, index) => {
            const part = await encodeStrip(bitmap, top, height, japanesePhoto);
            const raw = await limited(scope.signal, () => recognizeCameraImage(part.blob, pair, scope));
            const lines = part.labels ? restoreMenu(raw, part.height, part.labels) : raw;

            // 세션 내부에서 OCR 엔진이 같은 이름을 돌려주더라도 페이지와 조각 사이에서 섞이지 않는다.
            return lines.map((line, n) => {
                const polygon = line.polygon?.map(([x, y]) => [
                    x * bitmap.width / part.width, top + y * height / part.height,
                ]);
                const id = ranges.length === 1 && /^[a-zA-Z0-9_-]{1,64}$/.test(line.id) ? line.id : "s" + index + "_" + n;
                return { ...line, id, polygon };
            });
        });
        return uniqueLines(joinStrips(groups, ranges));
    } finally {
        bitmap.close();
    }
}

/** 중복 ID가 한 개라도 있으면 모든 행에 순서대로 고유 ID를 부여한다. */
function uniqueLines(lines: CameraSegment[]) {
    if (new Set(lines.map(line => line.id)).size === lines.length) return lines;
    return lines.map((line, i) => ({ ...line, id: "line_" + i }));
}

/** 긴 문장도 누락하지 않도록 분할하고, 앞 문맥까지 포함해 요청당 12건·4,000 코드포인트를 지킨다. */
export function planBatches(lines: CameraSegment[], previous = "") {
    const preferred = splitBatches(lines, previous, true);
    if (!lines.some(line => line.text.length > 500) || preferred.batches.length < 2) return preferred;

    // 경계가 바뀌면서 문맥 길이 때문에 요청이 추가되면 기존 구성을 선택한다.
    const original = splitBatches(lines, previous, false);
    return preferred.batches.length <= original.batches.length ? preferred : original;
}

/** 분할 순서와 응답의 원문 소유 관계를 함께 기록한다. */
function splitBatches(lines: CameraSegment[], previous: string, natural: boolean) {
    const batches: CameraSegment[][] = [];
    const owners = new Map<string, string[]>();
    const reserved = new Set(lines.map(line => line.id));
    let serial = 0;
    let count = 0;
    for (const line of lines) {
        const points = Array.from(line.text.trim());
        const ids: string[] = [];
        for (let offset = 0; offset < points.length;) {
            const end = natural ? nextBreak(points, offset) : offset + 500;
            const text = points.slice(offset, end).join("").trim();
            offset = end;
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
