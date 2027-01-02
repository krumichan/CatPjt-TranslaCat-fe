"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";

import { composeImage, downloadImage } from "@/features/image-composition/compose";
import type { CameraCopy } from "@/features/camera-translation/messages";
import type { useCameraTranslation } from "@/features/camera-translation/useCameraTranslation";

type Photo = ReturnType<typeof useCameraTranslation>["photo"];
type Output = Awaited<ReturnType<typeof composeImage>> & { url: string; page: RenderInput };
const control = "min-h-10 rounded-xl border border-slate-300 px-3 text-sm font-semibold aria-pressed:bg-blue-700 aria-pressed:text-white";

type RenderInput = Pick<Photo, "blob" | "width" | "height" | "lines" | "translations">;

/** 표시와 저장에 같은 PNG를 사용한다. 편집 결과가 바뀌면 앞선 합성 주소를 폐기한다. */
export function CameraPreview({ photo, copy, targetLanguage }: {
    photo: Photo; copy: CameraCopy; targetLanguage: string;
}) {
    const [mode, setMode] = useState<"original" | "translated" | "compare">("translated");
    const [ratio, setRatio] = useState(50);
    const [output, setOutput] = useState<Output>();
    const [failed, setFailed] = useState<RenderInput>();
    const { blob, width, height, lines, translations } = photo;
    const page = useMemo(() => ({ blob, width, height, lines, translations }), [blob, width, height, lines, translations]);
    const result = output?.page === page ? output : undefined;

    useEffect(() => {
        if (!page.lines || !page.translations.size) return;
        const controller = new AbortController();
        let url: string | undefined;

        // 연속 입력을 묶고 이전 화면의 합성이 늦게 끝나도 저장 대상이 바뀌지 않게 한다.
        async function render() {
            const image = await createImageBitmap(page.blob);
            try {
                const regions = (page.lines ?? []).map((line, readingOrder) => ({
                    ...line, segmentId: line.id, readingOrder, sourceText: line.text,
                    edited: page.translations.get(line.id)?.edited, polygon: line.polygon ?? [],
                    translatedText: page.translations.get(line.id)?.text ?? null,
                }));
                const composed = await composeImage({ image, width: page.width, height: page.height,
                    targetLanguage, regions, signal: controller.signal });
                controller.signal.throwIfAborted();
                url = URL.createObjectURL(composed.blob);
                setOutput({ ...composed, url, page });
            } finally {
                image.close();
            }
        }
        const timer = setTimeout(() => {
            void render().catch(() => {
                if (!controller.signal.aborted) setFailed(page);
            });
        }, 160);
        return () => {
            clearTimeout(timer);
            controller.abort();
            if (url) URL.revokeObjectURL(url);
        };
    }, [page, targetLanguage]);

    return (
        <div className="space-y-3">
            {result && result.painted.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                    <div className="tc-tabs">
                    {(["original", "translated", "compare"] as const).map(value => (
                        <button type="button" key={value} aria-pressed={mode === value} className={control}
                            onClick={() => setMode(value)}>{copy[value]}</button>
                    ))}
                    </div>
                    <button className={control + " ml-auto"} type="button"
                        onClick={() => downloadImage(result.blob, "translation.png")}>{copy.download}</button>
                </div>
            )}
            {result && mode === "compare" && (
                <input type="range" min={0} max={100} value={ratio} className="w-full" aria-label={copy.compare}
                    onChange={e => setRatio(Number(e.target.value))} />
            )}
            <div className="max-h-[68vh] overflow-auto rounded-xl bg-slate-100 dark:bg-slate-950">
                <div className="relative mx-auto" style={{ maxWidth: photo.width }}>
                    <Image src={photo.url} width={photo.width} height={photo.height} alt={copy.preview}
                        unoptimized className="block h-auto w-full" />
                    {result && mode !== "original" && result.painted.length > 0 && (
                        <Image src={result.url} alt={copy.translated} width={photo.width} height={photo.height}
                            unoptimized className="absolute inset-0 h-full w-full"
                            style={{ clipPath: mode === "compare" ? "inset(0 " + (100 - ratio) + "% 0 0)" : undefined }} />
                    )}
                </div>
            </div>
            {result && result.skipped.length > 0 && <p role="status">{copy.skipped} ({result.skipped.length})</p>}
            {failed === page && <p role="alert">{copy.layoutError}</p>}
        </div>
    );
}
