"use client";

import { Camera } from "lucide-react";
import { useLocale } from "next-intl";
import { useEffect, useRef, useState } from "react";

import { getCameraCopy } from "@/features/camera-translation/messages";
import { CAMERA_TRANSLATION_PATH, type WordbookEntry, type WordbookPage } from "@/features/camera-translation/model";
import { Link } from "@/navigation";
import { CameraRequestError, deleteWordbookEntry, readWordbook } from "@/services/camera-translation/cameraTranslationService";

const button = "inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-50 dark:border-slate-600";

/** 현재 로그인 계정의 저장 표현을 읽고 서버 버전을 기준으로 삭제한다. */
export function WordbookWorkspace({ sessionId }: { sessionId: string }) {
    const locale = useLocale();
    const copy = getCameraCopy(locale);
    const active = useRef<AbortController | null>(null);
    const [page, setPage] = useState<WordbookPage | null>(null);
    const [working, setWorking] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const loading = page === null && error === null;

    useEffect(() => {
        const controller = new AbortController();
        active.current = controller;

        // 라우트에 들어올 때 번역 화면에서 저장한 목록을 새로 읽는다.
        void readWordbook(null, { sessionId, signal: controller.signal }).then((result) => {
            if (!controller.signal.aborted) setPage(result);
        }).catch(() => {
            if (!controller.signal.aborted) setError(copy.requestError);
        }).finally(() => {
            if (active.current === controller) active.current = null;
        });

        return () => active.current?.abort();
    }, [sessionId, copy.requestError]);

    /** 계정이나 화면이 바뀌면 진행 중인 목록 요청과 삭제 결과를 버린다. */
    async function run(task: (signal: AbortSignal) => Promise<void>) {
        if (active.current) return;
        const controller = new AbortController();
        active.current = controller;
        setWorking(true);
        setError(null);
        try {
            await task(controller.signal);
        } catch (failure) {
            if (controller.signal.aborted) return;
            setError(failure instanceof CameraRequestError && failure.status === 412
                ? copy.conflict
                : copy.requestError);
        } finally {
            if (active.current === controller) active.current = null;
            if (!controller.signal.aborted) setWorking(false);
        }
    }

    /** 다음 페이지의 커서가 거절되면 한 번 첫 페이지를 읽어 목록 전체를 교체한다. */
    function load(cursor: string | null) {
        return run(async (signal) => {
            let append = Boolean(cursor);
            let next: WordbookPage;
            try {
                next = await readWordbook(cursor, { sessionId, signal });
            } catch (failure) {
                // 구버전 커서가 전환 뒤 거절되는 경우에만 원점부터 다시 읽는다.
                if (!cursor || !(failure instanceof CameraRequestError)
                    || failure.status !== 400 || failure.code !== "INVALID_INPUT") {
                    throw failure;
                }
                append = false;
                next = await readWordbook(null, { sessionId, signal });
            }

            signal.throwIfAborted();
            setPage((previous) => append && previous
                ? { ...next, items: [...previous.items, ...next.items] }
                : next);
        });
    }

    /** 보이는 표현 한 건을 사용자 확인 뒤에만 삭제한다. */
    function remove(entry: WordbookEntry) {
        if (active.current || !window.confirm(copy.confirmRemove)) return;
        return run(async (signal) => {
            await deleteWordbookEntry(entry, { sessionId, signal });
            signal.throwIfAborted();
            setPage((previous) => previous && {
                ...previous,
                items: previous.items.filter(({ id }) => id !== entry.id),
            });
        });
    }

    return (
        <main className="mx-auto w-full max-w-4xl space-y-6 px-5 pb-12 pt-24 sm:px-8">
            <header className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-2">
                    <h1 className="text-3xl font-bold">{copy.wordbookTitle}</h1>
                    <p className="text-sm text-slate-600 dark:text-slate-300">{copy.wordbookDescription}</p>
                </div>
                <Link href={CAMERA_TRANSLATION_PATH} className={button}>
                    <Camera className="size-4" aria-hidden="true" /> {copy.cameraTitle}
                </Link>
            </header>

            {(loading || working) && <p role="status" className="text-sm">{copy.loading}</p>}
            {error && (
                <div className="flex flex-wrap items-center gap-3">
                    <p role="alert" className="text-sm text-red-600 dark:text-red-300">{error}</p>
                    <button type="button" className={button} disabled={working} onClick={() => void load(null)}>
                        {copy.retry}
                    </button>
                </div>
            )}
            {page && (
                <>
                    {page.items.length === 0 && !page.nextCursor && <p>{copy.empty}</p>}
                    <ul className="space-y-3">
                        {page.items.map((entry) => (
                            <li key={entry.id}
                                className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
                                <div className="min-w-0 flex-1 space-y-1">
                                    <p className="text-xs font-semibold uppercase text-slate-600 dark:text-slate-300">
                                        {entry.sourceLanguage} → {entry.targetLanguage}
                                    </p>
                                    <p className="break-words font-semibold" lang={entry.sourceLanguage}>{entry.sourceText}</p>
                                    <p className="break-words" lang={entry.targetLanguage}>{entry.targetText}</p>
                                    {entry.context && <p className="break-words text-sm text-slate-600 dark:text-slate-300">{entry.context}</p>}
                                </div>
                                <button type="button" className={button} disabled={working} onClick={() => void remove(entry)}>
                                    {copy.remove}
                                </button>
                            </li>
                        ))}
                    </ul>
                    {page.nextCursor && (
                        <button type="button" className={button} disabled={working} onClick={() => void load(page.nextCursor)}>
                            {copy.more}
                        </button>
                    )}
                </>
            )}
        </main>
    );
}
