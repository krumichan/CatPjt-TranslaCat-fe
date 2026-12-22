"use client";

import { ImageIcon } from "lucide-react";
import Image from "next/image";
import { useState } from "react";

import type { ImageTranslationMessages } from "@/features/image-translation/messages";
import { retryableImagePages, type ImageJob } from "@/features/image-translation/model";

import { actionButton, panelStyle } from "./ImageTranslationInputs";

type Props = {
    job: ImageJob;
    messages: ImageTranslationMessages;
    previews: Readonly<Record<string, string>>;
    busy: boolean;
    onRetry: (ids: string[]) => void;
};

/** 전체 페이지 순서는 유지하고 서버가 허용한 실패 페이지만 선택해 다시 번역한다. */
export function ImagePageResults({ job, messages, previews, busy, onRetry }: Props) {
    const [onlyFailures, setOnlyFailures] = useState(false);
    const [skipped, setSkipped] = useState<ReadonlySet<string>>(() => new Set());
    const retryable = retryableImagePages(job);
    const candidates = new Set(retryable.map((page) => page.pageId));
    const selected = retryable.filter((page) => !skipped.has(page.pageId));
    const hasFailures = job.pages.some((page) => page.state === "FAILED");
    const visible = onlyFailures && hasFailures ? job.pages.filter((page) => page.state === "FAILED") : job.pages;

    // 현재 응답에서 사라진 실패 항목은 이전 선택과 관계없이 요청에서 제외한다.
    const label = selected.length === 1
        ? messages.retryOne.replace("{page}", String(selected[0].order + 1))
        : messages.retryCount.replace("{count}", String(selected.length));

    // 빠르게 연속 선택해도 다른 쪽의 체크 상태를 덮어쓰지 않는다.
    function toggle(pageId: string, checked: boolean) {
        setSkipped((previous) => {
            const next = new Set(previous);
            if (checked) next.delete(pageId);
            else next.add(pageId);
            return next;
        });
    }

    return (
        <section className={panelStyle + " min-w-0 space-y-3"} aria-label={messages.pageResults}>
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-bold">{messages.pageResults}</h3>
                {hasFailures && (
                    <label className="inline-flex min-h-11 items-center gap-2 text-sm">
                        <input type="checkbox" checked={onlyFailures} onChange={(event) => setOnlyFailures(event.target.checked)} />
                        {messages.failedOnly}
                    </label>
                )}
            </div>
            <ol className="flex snap-x gap-2 overflow-x-auto pb-2">
                {visible.map((page) => {
                    const failed = page.state === "FAILED";
                    const allowed = candidates.has(page.pageId);
                    const checked = allowed && !skipped.has(page.pageId);
                    const number = page.order + 1;
                    const url = previews[page.pageId];
                    const tile = (
                        <>
                            <span className="relative grid h-16 w-full place-items-center overflow-hidden rounded-xl bg-slate-100 dark:bg-slate-800">
                                {url ? (
                                    <Image
                                        src={url}
                                        alt=""
                                        fill
                                        unoptimized
                                        referrerPolicy="no-referrer"
                                        className={failed ? "object-cover object-top grayscale" : "object-cover object-top"}
                                    />
                                ) : <ImageIcon aria-hidden="true" className="size-5 text-slate-400" />}
                            </span>
                            <span className="mt-1 block font-semibold">{messages.page} {number}</span>
                            <span className={failed ? "text-orange-800 dark:text-orange-300" : "text-slate-600 dark:text-slate-300"}>
                                {messages.pageStatuses[page.state]}
                            </span>
                        </>
                    );

                    return (
                        <li className="w-24 shrink-0 snap-start text-center text-xs" key={page.pageId}>
                            {allowed ? (
                                <label className={`relative block cursor-pointer rounded-2xl border-2 p-1 focus-within:ring-2 focus-within:ring-inset focus-within:ring-blue-600 ${checked ? "border-indigo-500" : "border-transparent"}`}>
                                    {tile}
                                    <input
                                        type="checkbox"
                                        checked={checked}
                                        disabled={busy}
                                        onChange={(event) => toggle(page.pageId, event.target.checked)}
                                        className="absolute right-2 top-2 size-5 accent-indigo-600"
                                    />
                                </label>
                            ) : (
                                <a href={`#image-translation-page-${number}`} className="block rounded-2xl border-2 border-transparent p-1 hover:border-indigo-300">
                                    {tile}
                                </a>
                            )}
                        </li>
                    );
                })}
            </ol>
            {retryable.length > 0 && (
                <>
                    <p className="text-sm text-slate-600 dark:text-slate-300">{messages.retryHint}</p>
                    <button
                        type="button"
                        data-testid="image-translation-retry"
                        className={actionButton + " w-full"}
                        disabled={busy || !selected.length}
                        onClick={() => onRetry(selected.map((page) => page.pageId))}
                    >
                        {selected.length ? label : messages.retry}
                    </button>
                </>
            )}
        </section>
    );
}
