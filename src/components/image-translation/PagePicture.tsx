"use client";

import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";

import type { ImageLanguage, ImageSegment } from "@/features/image-translation/model";
import type { PageMediaProps } from "@/features/image-translation/useImagePage";
import { webtoonRegions } from "@/features/image-translation/webtoonPage";
import { TranslatedPicture } from "./TranslatedPicture";

export type ReaderProps = PageMediaProps & {
    translated: boolean;
    targetLanguage: ImageLanguage;
    onPreview?: (pageId: string, url: string) => void;
};

export type Picture = ReaderProps & {
    url: string;
    width: number;
    height: number;
    segments: ImageSegment[];
    onBroken: () => void;
};

// 화면 근처의 페이지만 합성하고 멀어지면 PNG를 해제한다. 원본과 수정본 데이터는 유지한다.
function useNearbyPicture() {
    const container = useRef<HTMLDivElement>(null);
    const [nearby, setNearby] = useState(false);
    useEffect(() => {
        const node = container.current;
        if (!node) return;
        if (typeof IntersectionObserver === "undefined") {
            const frame = requestAnimationFrame(() => setNearby(true));
            return () => cancelAnimationFrame(frame);
        }

        const observer = new IntersectionObserver(([entry]) => setNearby(entry.isIntersecting), {
            rootMargin: "80% 0px",
        });
        observer.observe(node);
        return () => observer.disconnect();
    }, []);
    return { container, nearby };
}

// 원본을 항상 같은 크기로 유지하고 해당 페이지에만 사용자의 수정 사항을 적용한다.
export function PagePicture(props: Picture) {
    const { messages, page, url, width, height, translated, segments, onPreview, onBroken } = props;
    const [image, setImage] = useState<HTMLImageElement>();
    const [plain, setPlain] = useState(false);
    const [visited, setVisited] = useState(translated);
    const [revision, setRevision] = useState(0);
    const [changes, setChanges] = useState(new Map<string, string>());
    const regions = useMemo(() => webtoonRegions(segments, changes), [segments, changes]);
    const { container, nearby } = useNearbyPicture();
    // 원본 모드로 처음 만난 페이지는 전환 전까지 합성하지 않는다.
    useEffect(() => {
        if (!translated || visited) return;
        const frame = requestAnimationFrame(() => setVisited(true));
        return () => cancelAnimationFrame(frame);
    }, [translated, visited]);

    const canRender = regions.some((region) => region.translatedText?.trim() && !region.needsReview);

    return (
        <div ref={container}>
            <div className="grid grid-cols-1 has-[[data-composed=true]]:[&>img:first-child]:invisible">
                <Image
                    key={plain ? "plain" : "cors"}
                    src={url}
                    alt={page.fileName || messages.page + " " + (page.order + 1)}
                    width={width}
                    height={height}
                    loading={page.order < 5 ? "eager" : "lazy"}
                    unoptimized
                    crossOrigin={plain ? undefined : "anonymous"}
                    referrerPolicy="no-referrer"
                    className="col-start-1 row-start-1 block h-auto w-full"
                    onLoad={(event) => {
                        setImage(event.currentTarget);
                        onPreview?.(page.pageId, url);
                    }}
                    onError={() => {
                        // 원본 읽기만 허용된 주소는 일반 이미지로 한 번 더 표시한다.
                        if (!plain) setPlain(true);
                        else onBroken();
                    }}
                />
                {nearby && visited && image && !plain && canRender && (
                    <TranslatedPicture key={revision} {...props} segments={regions} image={image} />
                )}
            </div>
            {segments.length > 0 && (
                <div className="px-3 pb-3 text-sm">
                    <p className="sr-only" dir="auto">
                        {regions.map((region) => translated && region.translatedText && !region.needsReview
                            ? region.translatedText : region.sourceText).join("\n")}
                    </p>
                    <div role="status">
                        {translated && plain ? messages.renderFailed : translated && !canRender ? messages.noTranslation : null}
                    </div>
                    <details>
                        <summary className="cursor-pointer py-2 font-medium">{messages.editTranslation}</summary>
                        <form className="space-y-3" onSubmit={(event) => {
                            event.preventDefault();
                            const values = new FormData(event.currentTarget);
                            const next = new Map<string, string>();

                            // 검토 대상은 사용자가 변경한 경우에만 합성한다.
                            for (const segment of segments) {
                                const text = String(values.get(segment.segmentId) ?? "").trim();
                                if (text !== (segment.translatedText ?? "").trim()) next.set(segment.segmentId, text);
                            }
                            setChanges(next);
                            setRevision((value) => value + 1);
                        }}>
                            {regions.map((region) => (
                                <label key={region.segmentId} className="block space-y-1 break-words">
                                    <span dir="auto">{region.sourceText}</span>
                                    {region.needsReview && <span className="ml-2 text-amber-700">{messages.needsReview}</span>}
                                    <textarea
                                        name={region.segmentId}
                                        aria-label={messages.translatedText + " " + (region.readingOrder + 1)}
                                        defaultValue={region.translatedText ?? ""}
                                        className="block w-full rounded-lg border bg-transparent p-2"
                                        dir="auto"
                                    />
                                </label>
                            ))}
                            <button type="submit" className="rounded-lg bg-blue-700 px-4 py-2 font-semibold text-white">
                                {messages.applyTranslation}
                            </button>
                        </form>
                    </details>
                </div>
            )}
        </div>
    );
}
