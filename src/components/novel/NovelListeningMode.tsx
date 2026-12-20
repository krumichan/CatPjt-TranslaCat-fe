"use client";

import { useEffect, useRef } from "react";
import { ChevronDown, Square } from "lucide-react";
import NovelLocalizedText from "@/components/novel/NovelLocalizedText";
import NovelPlaybackControls from "@/components/novel/NovelPlaybackControls";
import NovelSentence from "@/components/novel/NovelSentence";
import { readerLabels } from "@/features/novel/readerLabels";
import type { NovelReaderController } from "@/hooks/novel/useNovelReaderController";
import type { ReaderSnapshot } from "@/types/novel/reader";

interface Props {
    controller: NovelReaderController;
    snapshot: ReaderSnapshot;
    translated: boolean;
    openingId?: string;
    onChooseSource: (id: string) => void;
    onClose: () => void;
}

/** 원문과 번역을 한 줄씩 보여주고, 스크롤 영역 밖에 낭독 조작을 고정한다. */
export default function NovelListeningMode({ controller, snapshot, translated, openingId, onChooseSource, onClose }: Props) {
    const dialog = useRef<HTMLDialogElement>(null);
    const { audio, locale, targetLanguage } = controller;
    const labels = readerLabels(locale, targetLanguage);

    useEffect(() => {
        // 브라우저 모달은 뒤쪽 읽기 화면의 탭 이동과 스크롤을 막는다.
        const element = dialog.current;
        element?.showModal();
        return () => element?.close();
    }, []);

    useEffect(() => {
        // 실제 재생 전에는 본문에서 잡은 시작점만 표시한다. 재생 이후에는 활성 문단을 따라간다.
        if (!openingId || audio.status !== "idle") return;

        document.getElementById(`novel-segment-${openingId}`)?.scrollIntoView({ block: "nearest", behavior: "instant" });
    }, [openingId, audio.status]);

    return <dialog ref={dialog} aria-label={labels.listeningMode}
        onCancel={event => { event.preventDefault(); onClose(); }}
        className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none flex-col overflow-hidden bg-slate-50 text-slate-900 open:flex dark:bg-slate-950 dark:text-slate-100">
        <header className="mx-auto flex w-full max-w-3xl items-center gap-2 border-b border-indigo-100 px-3 py-2 dark:border-slate-800">
            <button type="button" aria-label={labels.closeListening} onClick={onClose}
                className="grid size-11 shrink-0 place-items-center rounded-xl text-indigo-700 hover:bg-indigo-100 focus-visible:outline-2 dark:text-indigo-200 dark:hover:bg-indigo-950">
                <ChevronDown size={25} aria-hidden="true" />
            </button>
            <h2 className="min-w-0 flex-1 truncate px-1 text-sm font-semibold sm:text-base">
                <NovelLocalizedText value={snapshot.title} locale={locale} targetLanguage={targetLanguage} />
            </h2>
            <span className="shrink-0 text-xs text-slate-600 dark:text-slate-300">
                {labels.disclosure}
                {audio.comparisonMode && <span data-novel-audio-qa={audio.comparisonMode}
                    className="block text-right font-semibold text-indigo-700 dark:text-indigo-200">
                    QA · {audio.comparisonMode.toUpperCase()}
                </span>}
            </span>
            <button type="button" onClick={audio.stop} aria-label={labels.stop} title={labels.stop} disabled={audio.status === "idle"}
                className="grid size-11 shrink-0 place-items-center rounded-xl hover:bg-indigo-100 focus-visible:outline-2 disabled:opacity-40 dark:hover:bg-indigo-950">
                <Square size={17} aria-hidden="true" />
            </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-gradient-to-b from-indigo-100/60 via-slate-50 to-slate-50 dark:from-indigo-950/35 dark:via-slate-950 dark:to-slate-950">
            <article className="mx-auto max-w-3xl space-y-4 break-words px-4 py-8 leading-relaxed sm:px-8"
                style={{ fontSize: `${Math.max(18, controller.fontSize)}px` }}>
                {snapshot.segments.map(segment => <NovelSentence
                    key={segment.id}
                    segment={segment}
                    locale={locale}
                    view="parallel"
                    targetLanguage={targetLanguage}
                    listening
                    active={audio.status === "playing" && audio.segmentId === segment.id}
                    onJump={onChooseSource}
                    repair={(id, clickedAt) => void controller.repair(id, clickedAt)}
                    repairing={controller.repairTimings?.state === "RUNNING"}
                    repairRequested={controller.repairTimings?.targetIds.includes(segment.id)}
                />)}
            </article>
        </div>

        <footer className="shrink-0 border-t border-indigo-100 bg-white pb-[env(safe-area-inset-bottom)] dark:border-slate-800 dark:bg-slate-900">
            <NovelPlaybackControls audio={audio} locale={locale} targetLanguage={targetLanguage}
                translated={translated} openingId={openingId} />
        </footer>
    </dialog>;
}
