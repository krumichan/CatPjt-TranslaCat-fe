"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

import { downloadImage } from "@/features/image-composition/compose";
import { renderWebtoonPage } from "@/features/image-translation/webtoonPage";
import type { Picture } from "./PagePicture";

type Rendered = {
    url: string;
    blob: Blob;
    partial: boolean;
};

// 번역 화면이 사라질 때 열었던 자막도 함께 해제한다.
function HeldCaptions({ segments, held, width, height }: Pick<Picture, "segments" | "width" | "height"> & {
    held: string[];
}) {
    const [selected, select] = useState<string>();
    return (
        <div className="pointer-events-none relative col-start-1 row-start-1">
            {segments.map(line => {
                if (!held.includes(line.segmentId) || !line.translatedText) return null;
                const x = line.polygon.reduce((sum, point) => sum + point[0], 0) / 4 / width;
                const y = line.polygon.reduce((sum, point) => sum + point[1], 0) / 4 / height;
                const open = selected === line.segmentId;
                return (
                    <button key={line.segmentId} type="button" aria-expanded={open}
                        aria-label={line.sourceText + " → " + line.translatedText}
                        className={"pointer-events-auto absolute min-h-9 min-w-9 -translate-x-1/2 -translate-y-1/2 rounded-xl bg-slate-950/90 p-2 text-sm font-semibold text-white shadow ring-1 ring-white "
                            + (open ? "z-20 max-h-[75%] w-3/4 overflow-auto whitespace-pre-wrap break-words" : "z-10")}
                        style={{
                            left: (open ? 50 : Math.max(8, Math.min(92, x * 100))) + "%",
                            top: (open ? 50 : Math.max(4, Math.min(96, y * 100))) + "%",
                        }}
                        onKeyDown={event => { if (event.key === "Escape") select(undefined); }}
                        onClick={() => select(open ? undefined : line.segmentId)}>
                        {open ? line.translatedText : "文"}
                    </button>
                );
            })}
        </div>
    );
}

// 합성에 실패할 때 원본을 유지하며, 새 결과가 준비된 뒤에만 다운로드를 허용한다.
export function TranslatedPicture({ image, width, height, targetLanguage, segments, messages, translated, page }: Picture & {
    image: HTMLImageElement;
}) {
    const [result, setResult] = useState<Rendered>();
    const [ready, setReady] = useState(false);
    const [held, setHeld] = useState<string[]>([]);
    const [failed, setFailed] = useState(false);
    useEffect(() => {
        const controller = new AbortController();
        let objectUrl: string | undefined;

        // 원본/번역본 전환은 이 효과를 재실행하지 않는다. 편집 시에는 새 인스턴스가 처리한다.
        void renderWebtoonPage(image, width, height, targetLanguage, segments, controller.signal)
            .then(({ blob, painted, skipped, captions }) => {
                if (controller.signal.aborted) return;
                // 안전한 여백이 없는 번역은 PNG에 굽지 않고 선택했을 때만 표시한다.
                setHeld(captions);
                if (!painted.length && captions.length) return;
                if (!painted.length) {
                    setFailed(true);
                    return;
                }
                objectUrl = URL.createObjectURL(blob);
                setResult({ url: objectUrl, blob, partial: !!skipped.length || painted.length < segments.length });
            })
            .catch(() => {
                if (!controller.signal.aborted) setFailed(true);
            });

        return () => {
            controller.abort();
            if (objectUrl) URL.revokeObjectURL(objectUrl);
        };
    }, [image, width, height, targetLanguage, segments]);

    const visible = translated && ready && !failed;
    return (
        <>
            {result && !failed && (
                <Image
                    src={result.url}
                    alt=""
                    width={width}
                    height={height}
                    loading="eager"
                    unoptimized
                    className={visible ? "col-start-1 row-start-1 block h-auto w-full" : "invisible col-start-1 row-start-1 h-auto w-full"}
                    data-composed={visible}
                    onLoad={() => setReady(true)}
                    onError={() => setFailed(true)}
                />
            )}
            {translated && !!held.length && (
                <HeldCaptions {...{ segments, width, height, held }} />
            )}
            <div
                className={"col-start-1 row-start-2 flex min-h-12 items-center justify-end gap-2 px-3 py-1 text-sm"
                    + (translated ? "" : " invisible")}
                data-display={visible ? result?.partial ? "partial" : "translated" : undefined}
            >
                <span role="status" className="mr-auto">
                    {failed ? messages.renderFailed : held.length ? result ? messages.heldSome : messages.heldAll : !ready ? messages.rendering : result?.partial ? messages.partialRender : null}
                </span>
                {result && visible && (
                    <button type="button" className="shrink-0 rounded-full border px-3 py-2 font-semibold"
                        onClick={() => downloadImage(result.blob, "page-" + (page.order + 1) + ".png")}>
                        {messages.saveImage}
                    </button>
                )}
            </div>
        </>
    );
}
