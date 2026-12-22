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
    const [overlay, setOverlay] = useState(true);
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
            <div className="flex flex-wrap items-center gap-3">
                <label className="flex min-h-10 items-center gap-2 font-semibold">
                    <input type="checkbox" checked={overlay} onChange={(event) => setOverlay(event.target.checked)} />
                    {messages.showTranslation}
                </label>
            </div>

            {job.pages.map((page) => (
                <ImageReaderPage
                    key={page.pageId}
                    jobId={job.jobId}
                    page={page}
                    messages={messages}
                    sessionId={sessionId}
                    overlay={overlay}
                    onPreview={rememberPreview}
                />
            ))}
        </section>
    );
}
