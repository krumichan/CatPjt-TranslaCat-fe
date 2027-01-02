"use client";

import { Choice } from "@/components/common/Choice";
import { useEffect, useRef } from "react";
import { ChevronDown, LocateFixed, Square } from "lucide-react";
import { novelVoice } from "@/features/novel/translationLanguage";
import { useNovelPreferences } from "@/hooks/novel/useNovelPreferences";
import NovelLocalizedText from "@/components/novel/NovelLocalizedText";
import NovelPlaybackControls from "@/components/novel/NovelPlaybackControls";
import NovelSentence from "@/components/novel/NovelSentence";
import NovelExpressionReader from "@/components/novel/NovelExpressionReader";
import { readerLabels } from "@/features/novel/readerLabels";
import type { NovelReaderController } from "@/hooks/novel/useNovelReaderController";
import type { ReaderSnapshot } from "@/types/novel/reader";

interface Props {
    controller: NovelReaderController;
    snapshot: ReaderSnapshot;
    translated: boolean;
    openingId?: string;
    onChooseSource: (id: string) => void;
    onRememberSource: (id: string) => void;
    onClose: () => void;
}

/** 원문과 번역을 한 줄씩 보여주고, 스크롤 영역 밖에 낭독 조작을 고정한다. */
export default function NovelListeningMode({ controller, snapshot, translated, openingId, onChooseSource, onRememberSource, onClose }: Props) {
    const dialog = useRef<HTMLDialogElement>(null);
    const { audio, locale, targetLanguage } = controller;
    const labels = readerLabels(locale, targetLanguage);
    const preferences = useNovelPreferences();

    // 보이스를 바꾸면 현재 위치만 기억한다. 새 보이스의 합성은 다음 재생 동작까지 시작하지 않는다.
    const changeVoice = (value: string) => {
        const voice = novelVoice(value);
        if (voice === preferences.voice) return;
        if (audio.segmentId) onRememberSource(audio.segmentId);
        audio.stop();
        audio.setLanguage("ja");
        preferences.setVoice(voice);
    };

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
        <header className="mx-auto flex w-full max-w-[43rem] items-center gap-2 border-b border-indigo-100 px-3 pt-[max(.5rem,env(safe-area-inset-top))] pb-2 dark:border-slate-800">
            <button type="button" aria-label={labels.closeListening} onClick={onClose}
                className="grid size-11 shrink-0 place-items-center rounded-xl text-indigo-700 hover:bg-indigo-100 focus-visible:outline-2 dark:text-indigo-200 dark:hover:bg-indigo-950">
                <ChevronDown size={25} aria-hidden="true" />
            </button>
            <h2 className="min-w-0 flex-1 truncate px-1 text-sm font-semibold sm:text-base">
                <NovelLocalizedText value={snapshot.title} locale={locale} targetLanguage={targetLanguage} />
            </h2>
            <span className="shrink-0 text-xs text-slate-600 dark:text-slate-300">{labels.disclosure}</span>
            <button type="button" onClick={audio.stop} aria-label={labels.stop} title={labels.stop} disabled={audio.status === "idle"}
                className="grid size-11 shrink-0 place-items-center rounded-xl hover:bg-indigo-100 focus-visible:outline-2 disabled:opacity-40 dark:hover:bg-indigo-950">
                <Square size={17} aria-hidden="true" />
            </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-white dark:bg-slate-950">
            <NovelExpressionReader controller={controller} snapshot={snapshot} listening>
                <article className="mx-auto max-w-[43rem] space-y-2 px-3 py-6 leading-[1.85] [overflow-wrap:anywhere] sm:px-5"
                    style={{ fontSize: `${Math.max(18, controller.fontSize)}px` }}>
                    {snapshot.segments.map(segment => <NovelSentence
                        key={segment.id}
                        segment={segment}
                        locale={locale}
                        view="parallel"
                        targetLanguage={targetLanguage}
                        listening
                        startHere={audio.status === "idle" && openingId === segment.id}
                        active={audio.status === "playing" && audio.segmentId === segment.id}
                        onJump={onChooseSource}
                        repair={(id, clickedAt) => void controller.repair(id, clickedAt)}
                        repairing={controller.repairTimings?.state === "RUNNING"}
                        repairRequested={controller.repairTimings?.targetIds.includes(segment.id)}
                    />)}
                </article>
            </NovelExpressionReader>
        </div>

        <footer className="max-h-[52dvh] shrink-0 overflow-y-auto bg-white px-2 pb-[max(.5rem,env(safe-area-inset-bottom))] dark:bg-slate-950">
            <div className="mx-auto max-w-[43rem] rounded-3xl bg-indigo-50 pt-1 dark:bg-slate-900">
                <div className="flex flex-wrap items-center justify-between gap-x-2 px-4 text-xs font-semibold text-indigo-900 sm:px-8 dark:text-indigo-100">
                    {audio.status === "playing" && audio.segmentId ? (
                        <button type="button" onClick={audio.followCurrent} title={labels.follow}
                            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg hover:underline">
                            <LocateFixed size={16} aria-hidden="true" />{labels.returnToLine}
                        </button>
                    ) : <span className="py-2">{audio.status === "idle" ? labels.chooseLine : labels.listeningMode}</span>}
                    {audio.language === "ja" ? (
                        <label className="flex min-h-11 items-center gap-1.5">
                            <span className="sr-only sm:not-sr-only">{labels.originalVoice}</span>
                            <Choice aria-label={labels.originalVoice} value={preferences.voice} disabled={!preferences.ready}
                                onChange={event => changeVoice(event.target.value)}
                                className="min-h-11 min-w-0 cursor-pointer rounded-lg bg-transparent px-1 text-base font-semibold dark:[color-scheme:dark]">
                                <option value="marin">Marin</option>
                                <option value="qwen-prepared-01">Fish 1</option>
                                <option value="qwen-prepared-02">Fish 2</option>
                            </Choice>
                        </label>
                    ) : <span className="inline-flex min-h-11 items-center">{labels.translatedAudio} · Marin</span>}
                </div>
                <NovelPlaybackControls audio={audio} locale={locale} targetLanguage={targetLanguage}
                    translated={translated} openingId={openingId} />
            </div>
        </footer>
    </dialog>;
}
