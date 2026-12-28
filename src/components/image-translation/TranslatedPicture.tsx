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

// 합성에 실패할 때 원본을 유지하며, 새 결과가 준비된 뒤에만 다운로드를 허용한다.
export function TranslatedPicture({ image, width, height, targetLanguage, segments, messages, translated, page }: Picture & {
    image: HTMLImageElement;
}) {
    const [result, setResult] = useState<Rendered>();
    const [ready, setReady] = useState(false);
    const [failed, setFailed] = useState(false);
    useEffect(() => {
        const controller = new AbortController();
        let objectUrl: string | undefined;

        // 원본/번역본 전환은 이 효과를 재실행하지 않는다. 편집 시에는 새 인스턴스가 처리한다.
        void renderWebtoonPage(image, width, height, targetLanguage, segments, controller.signal)
            .then(({ blob, painted, skipped }) => {
                if (controller.signal.aborted) return;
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
            <div
                className={"col-start-1 row-start-2 flex min-h-12 items-center justify-end gap-2 px-3 py-1 text-sm"
                    + (translated ? "" : " invisible")}
                data-display={visible ? result?.partial ? "partial" : "translated" : undefined}
            >
                <span role="status" className="mr-auto">
                    {failed ? messages.renderFailed : !ready ? messages.rendering : result?.partial ? messages.partialRender : null}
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
