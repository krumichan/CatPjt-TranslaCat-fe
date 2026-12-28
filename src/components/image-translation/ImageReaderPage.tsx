"use client";

import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";

import { downloadImage } from "@/features/image-composition/compose";
import type { ImageLanguage, ImageSegment } from "@/features/image-translation/model";
import { usePageProximity, usePageResult, type PageMediaProps } from "@/features/image-translation/useImagePage";
import { renderWebtoonPage, webtoonRegions } from "@/features/image-translation/webtoonPage";

type ReaderProps = PageMediaProps & {
    translated: boolean;
    targetLanguage: ImageLanguage;
    onPreview?: (pageId: string, url: string) => void;
};

type Picture = ReaderProps & {
    url: string;
    width: number;
    height: number;
    segments: ImageSegment[];
    onBroken: () => void;
};

type Rendered = {
    url: string;
    blob: Blob;
    partial: boolean;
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

// 합성에 실패할 때 원본을 유지하며, 새 결과가 준비된 뒤에만 다운로드를 허용한다.
function TranslatedPicture({ image, width, height, targetLanguage, segments, messages, translated, page }: Picture & {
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

// 원본을 항상 같은 크기로 유지하고 해당 페이지에만 사용자의 수정 사항을 적용한다.
function PagePicture(props: Picture) {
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

/** 서버의 페이지 순서와 재시도 정책을 유지하고 현재 원본에만 번역 이미지를 연결한다. */
export function ImageReaderPage(props: ReaderProps) {
    const { messages, page } = props;
    const { ref, near } = usePageProximity(page.order < 5);
    const [attempt, setAttempt] = useState(0);
    const [brokenAttempt, setBrokenAttempt] = useState<number>();
    const fetchable = ["READY", "NO_TEXT", "FAILED"].includes(page.state);
    const result = usePageResult(props, fetchable && near, attempt);
    const detail = result?.page;
    const pageNumber = page.order + 1;

    // 만료된 서명은 한 번 갱신한 뒤 사용자가 직접 재시도할 수 있게 한다.
    function handleAssetError() {
        if (attempt === 0) setAttempt(1);
        else setBrokenAttempt(attempt);
    }

    return (
        <article
            ref={ref}
            id={"image-translation-page-" + pageNumber}
            data-testid={"image-translation-page-" + pageNumber}
            data-page-state={page.state}
            aria-label={messages.page + " " + pageNumber}
            className="scroll-mt-32 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900"
        >
            <header className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <h3 className="text-sm font-semibold">{messages.page} {pageNumber}</h3>
                <span className="text-sm text-slate-600 dark:text-slate-300">{messages.pageStatuses[page.state]}</span>
            </header>
            {detail?.originalURL && detail.widthPx && detail.heightPx && brokenAttempt !== attempt ? (
                <PagePicture
                    key={attempt + "/" + page.state}
                    {...props}
                    url={detail.originalURL}
                    width={detail.widthPx}
                    height={detail.heightPx}
                    segments={detail.segments ?? []}
                    onBroken={handleAssetError}
                />
            ) : (
                <p className="min-h-28 p-4 text-center text-sm">
                    {!fetchable || !result ? messages.waiting : messages.imageUnavailable}
                </p>
            )}
            {page.failure && (
                <p className="px-4 py-2 text-sm text-amber-800 dark:text-amber-200">
                    {messages.failures[page.failure.code] ?? messages.operationFailed}
                </p>
            )}
            {(result?.failed || brokenAttempt === attempt) && (
                <button type="button" className="mx-4 my-3 rounded-lg border px-3 py-1.5 text-sm"
                    onClick={() => setAttempt((value) => value + 1)}>
                    {messages.retryRead}
                </button>
            )}
        </article>
    );
}
