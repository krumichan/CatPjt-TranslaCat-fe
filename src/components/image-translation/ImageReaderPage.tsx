"use client";

import { useState } from "react";

import { usePageProximity, usePageResult } from "@/features/image-translation/useImagePage";
import { PagePicture, type ReaderProps } from "./PagePicture";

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
