"use client";

import { useCallback, useState } from "react";

import type { ImageJob } from "@/features/image-translation/model";
import type { ImageTranslationMessages } from "@/features/image-translation/messages";

import { ImageReaderPage } from "./ImageReaderPage";
import { ImagePageResults } from "./ImagePageResults";

type JobProps = {
    job: ImageJob;
    sessionId?: string;
    messages: ImageTranslationMessages;
    busy: boolean;
};

/** 페이지를 고정 순서로 읽고 선택한 실패 항목의 재시도만 요청한다. */
export function ImageTranslationJobReader({ job, messages, sessionId, busy, onRetry }: JobProps & { onRetry: (ids: string[]) => void }) {
    const [translated, setTranslated] = useState(true);
    const [previews, setPreviews] = useState<Record<string, string>>({});

    // 현재 작업 화면을 벗어나면 서명 주소도 함께 사라지도록 메모리에서만 관리한다.
    const rememberPreview = useCallback((id: string, url: string) => {
        setPreviews((previous) => previous[id] === url ? previous : { ...previous, [id]: url });
    }, []);

    return (
        <section aria-label={messages.title} className="space-y-4">
            <ImagePageResults
                job={job}
                messages={messages}
                previews={previews}
                busy={busy}
                onRetry={onRetry}
            />
            <div className="sticky top-16 z-10 flex justify-center py-1">
                <div role="group" aria-label={messages.viewLabel}
                    className="inline-flex rounded-full border border-slate-200 bg-white p-1 shadow-sm dark:border-slate-700 dark:bg-slate-900">
                    {[false, true].map((mode) => (
                        <button
                            key={String(mode)}
                            type="button"
                            aria-pressed={translated === mode}
                            onClick={() => setTranslated(mode)}
                            className="min-h-11 min-w-24 rounded-full px-5 text-sm font-semibold aria-pressed:bg-blue-700 aria-pressed:text-white"
                        >
                            {mode ? messages.translatedView : messages.originalView}
                        </button>
                    ))}
                </div>
            </div>

            {job.pages.map((page) => (
                <ImageReaderPage
                    key={page.pageId}
                    jobId={job.jobId}
                    page={page}
                    messages={messages}
                    sessionId={sessionId}
                    translated={translated}
                    targetLanguage={job.targetLanguage}
                    onPreview={rememberPreview}
                />
            ))}
        </section>
    );
}
