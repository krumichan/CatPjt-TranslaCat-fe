"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

import { downloadImage } from "@/features/image-composition/compose";
import { exportWebtoonPng, heldTranslations } from "@/features/image-translation/captionExport";
import { renderWebtoonPage } from "@/features/image-translation/webtoonPage";
import type { Picture } from "./PagePicture";

type Rendered = {
    url: string;
    blob: Blob;
    partial: boolean;
    onlyCaptions: boolean;
    input: Picture["segments"];
};

type CaptionGroup = { id: string; left: number; top: number; texts: string[] };

// 축소된 화면에서 두 개의 36px 버튼이 겹치면 한 번에 모두 읽을 수 있게 묶는다.
function captionGroups({ segments, width, height, held }: Pick<Picture, "segments" | "width" | "height"> & {
    held: string[];
}, size: { w: number; h: number }) {
    const groups: CaptionGroup[] = [];
    for (const line of segments) {
        if (!held.includes(line.segmentId) || !line.translatedText) continue;
        const x = line.polygon.reduce((sum, point) => sum + point[0], 0) / 4 / width;
        const y = line.polygon.reduce((sum, point) => sum + point[1], 0) / 4 / height;
        const left = Math.max(18, Math.min(size.w - 18, size.w * x));
        const top = Math.max(18, Math.min(size.h - 18, size.h * y));
        const other = groups.find(g => Math.abs(g.left - left) < 40 && Math.abs(g.top - top) < 40);
        const text = line.sourceText + " → " + line.translatedText;
        if (other) other.texts.push(text);
        else groups.push({ id: line.segmentId, left, top, texts: [text] });
    }
    return groups;
}

// 번역 화면이 사라질 때 열었던 자막도 함께 해제한다.
function HeldCaptions(props: Pick<Picture, "segments" | "width" | "height"> & { held: string[] }) {
    const panel = useRef<HTMLDivElement>(null);
    const [size, resize] = useState({ w: 0, h: 0 });
    const [selected, select] = useState<string>();
    useEffect(() => {
        if (!panel.current) return;
        const observer = new ResizeObserver(([entry]) => {
            if (!entry) return;
            resize({ w: entry.contentRect.width, h: entry.contentRect.height });
            select(undefined);
        });
        observer.observe(panel.current);
        return () => observer.disconnect();
    }, []);
    const groups = size.w && size.h ? captionGroups(props, size) : [];
    return (
        <div ref={panel} className="pointer-events-none relative col-start-1 row-start-1">
            {groups.map(group => {
                const open = selected === group.id;
                const label = group.texts.join("\n");
                return (
                    <button key={group.id} type="button" aria-expanded={open} aria-label={label}
                        className={"pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 rounded-xl bg-slate-950/90 text-sm font-semibold text-white shadow ring-1 ring-white "
                            + (open ? "z-20 max-h-[75%] w-3/4 overflow-auto whitespace-pre-wrap break-words p-2" : "z-10")}
                        style={{
                            left: open ? "50%" : group.left,
                            top: open ? "50%" : group.top,
                            width: open ? undefined : 36,
                            height: open ? undefined : 36,
                        }}
                        onKeyDown={event => { if (event.key === "Escape") select(undefined); }}
                        onClick={() => select(open ? undefined : group.id)}>
                        {open ? label : group.texts.length > 1 ? "文" + group.texts.length : "文"}
                    </button>
                );
            })}
        </div>
    );
}

/** 합성에 실패하면 원본을 유지한다. 편집 시 상위에서 새 인스턴스로 교체한다. */
export function TranslatedPicture({ image, width, height, targetLanguage, segments, messages, translated, page }: Picture & {
    image: HTMLImageElement;
}) {
    const [result, setResult] = useState<Rendered>();
    const [ready, setReady] = useState(false);
    const [held, setHeld] = useState<string[]>([]);
    const [failed, setFailed] = useState(false);
    const pending = useRef<AbortController | null>(null);
    const [saving, setSaving] = useState(false);
    const [saveFailed, setSaveFailed] = useState(false);

    useEffect(() => {
        const controller = new AbortController();
        let objectUrl: string | undefined;

        // 원본/번역본 전환은 이 효과를 재실행하지 않는다. 편집 시에는 새 인스턴스가 처리한다.
        void renderWebtoonPage(image, width, height, targetLanguage, segments, controller.signal)
            .then(({ blob, painted, skipped, captions }) => {
                if (controller.signal.aborted) return;
                // 전부 보류된 경우에도 원화 아래에 번역을 저장할 수 있다.
                const heldIds = heldTranslations(segments, captions, skipped);
                setHeld(heldIds);
                if (!painted.length && !heldIds.length) {
                    setFailed(true);
                    return;
                }
                objectUrl = URL.createObjectURL(blob);
                setResult({
                    url: objectUrl, blob, input: segments, onlyCaptions: !painted.length,
                    partial: !!skipped.length || painted.length < segments.length,
                });
            })
            .catch(() => {
                if (!controller.signal.aborted) setFailed(true);
            });

        return () => {
            controller.abort();
            pending.current?.abort();
            pending.current = null;
            if (objectUrl) URL.revokeObjectURL(objectUrl);
        };
    }, [image, width, height, targetLanguage, segments]);

    // 편집 도중 이전 작업이 끝나도 오래된 PNG를 내보내지 않는다.
    async function save() {
        if (!result || result.input !== segments || pending.current) return;
        const controller = new AbortController();
        pending.current = controller;
        setSaving(true);
        setSaveFailed(false);
        try {
            const png = held.length
                ? await exportWebtoonPng(result.blob, segments, held, controller.signal)
                : result.blob;
            controller.signal.throwIfAborted();
            downloadImage(png, "page-" + (page.order + 1) + ".png");
        } catch {
            if (!controller.signal.aborted) setSaveFailed(true);
        } finally {
            if (pending.current === controller) {
                pending.current = null;
                setSaving(false);
            }
        }
    }

    const visible = translated && ready && !failed && result?.input === segments;
    const status = failed ? messages.renderFailed : saveFailed ? messages.exportFailed
        : !ready ? messages.rendering : result?.onlyCaptions ? messages.heldAll
        : held.length ? messages.heldSome : result?.partial ? messages.partialRender : null;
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
                    {status}
                </span>
                {result && visible && (
                    <button type="button" className="shrink-0 rounded-full border px-3 py-2 font-semibold"
                        disabled={saving} aria-busy={saving} onClick={() => void save()}>
                        {messages.saveImage}
                    </button>
                )}
            </div>
        </>
    );
}
