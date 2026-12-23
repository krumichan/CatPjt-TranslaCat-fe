"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Headphones, Languages } from "lucide-react";
import ReaderPager from "@/components/reader/ReaderPager";
import NovelSentence from "@/components/novel/NovelSentence";
import NovelExpressionReader from "@/components/novel/NovelExpressionReader";
import NovelLocalizedText from "@/components/novel/NovelLocalizedText";
import NovelLoadingPanels from "@/components/novel/NovelLoadingPanels";
import NovelListeningMode from "@/components/novel/NovelListeningMode";
import { readerLabels } from "@/features/novel/readerLabels";
import type { NovelReaderController } from "@/hooks/novel/useNovelReaderController";
import { novelTranslation } from "@/features/novel/translationLanguage";

/** 읽기 스크롤의 위쪽에 보이는 원문을 낭독의 시작점으로 잡는다. */
function visibleSource(article: HTMLElement | null, viewport: HTMLElement | null, readable: Set<string>) {
    const bounds = viewport?.getBoundingClientRect();
    const top = Math.max(0, bounds?.top ?? 0);
    const bottom = Math.min(window.innerHeight, bounds?.bottom ?? window.innerHeight);
    const rows = article?.querySelectorAll<HTMLElement>("[data-segment-id]") ?? [];
    for (const row of rows) {
        const id = row.dataset.segmentId;
        if (!id || !readable.has(id)) continue;

        const rect = row.getBoundingClientRect();
        if (rect.bottom > top && rect.top < bottom) return id;
    }
}

/** 회차의 읽기 화면과 별도 낭독 화면을 표시한다. */
export default function NovelReaderView({ controller: c }: { controller: NovelReaderController }) {
    const labels = readerLabels(c.locale, c.targetLanguage);
    const snapshot = c.snapshot;
    const [listening, setListening] = useState(false);
    const [alternateView, setAlternateView] = useState(false);
    // 언어 학습의 대조 보기는 기본값으로 유지한다. 본문 보기 전환은 번역이나 낭독을 호출하지 않는다.
    const view = alternateView ? (c.view === "ja" ? "ko" : "ja") : c.view;
    const viewAction = view !== "ja" ? labels.showSource
        : c.view === "parallel" ? labels.showParallel : labels.showTranslation;
    const [opening, setOpening] = useState<{ revision: string; id: string }>();
    const article = useRef<HTMLElement>(null);
    const readerScroll = useRef<{ viewport: HTMLElement | null; top: number } | null>(null);

    useLayoutEffect(() => {
        // 본문은 모달 동안 DOM에서 빠진다. 닫을 때 원래 위치를 복원해 재열기에서도 같은 조각을 찾는다.
        if (listening || !readerScroll.current) return;

        const { viewport, top } = readerScroll.current;
        readerScroll.current = null;
        (viewport ?? window).scrollTo({ top, behavior: "instant" });
    }, [listening]);

    // 렌더링으로 스크롤 위치가 바뀌기 전에 문단을 읽고, 낭독 시작 위치만 기록한다.
    const openListening = () => {
        if (!snapshot) return;

        const viewport = article.current?.closest<HTMLElement>(".overflow-y-auto") ?? null;
        const readable = new Set(snapshot.segments.filter(segment => segment.plainJa.trim()).map(segment => segment.id));
        const id = visibleSource(article.current, viewport, readable) ?? readable.values().next().value;
        readerScroll.current = { viewport, top: viewport?.scrollTop ?? window.scrollY };
        if (id) {
            setOpening({ revision: snapshot.revision, id });
        }
        c.audio.setFollow(true);
        setListening(true);
    };

    // 재생 전에는 시작 위치만 바꾼다. 재생 중인 경우에는 사용자의 탐색으로 처리한다.
    const chooseListeningSource = (id: string) => {
        if (!snapshot) return;

        setOpening({ revision: snapshot.revision, id });
        if (c.audio.status !== "idle") c.audio.jumpToSentence(id);
    };

    // 첫 요청은 완료될 수 있지만, 닫힌 창이 미디어를 재생하거나 다음 조각을 요청할 수 없다.
    const closeListening = () => {
        c.audio.closeReader();
        setListening(false);
    };
    const refused = snapshot?.segments.some(item => item.errorCode?.includes("REFUSAL"));
    const failed = snapshot?.segments.some(item => item.status === "FAILED");
    const onlyRefusals = refused && !snapshot?.segments.some(item => item.status === "FAILED" && !item.errorCode?.includes("REFUSAL"));
    const progressivePartial = snapshot?.state === "PARTIAL";
    const activeReading = ["loading", "playing", "paused", "waiting"].includes(c.audio.status);
    const canRepair = failed && !onlyRefusals;
    const showTranslationActions = canRepair || c.busy || refused || progressivePartial;
    return <>
        <div {...c.menu.menuHandlers} style={c.menu.containerStyle} className="min-h-full bg-white dark:bg-zinc-950 text-zinc-800 dark:text-zinc-100">
            <main className={`${c.menu.mainClassName} mx-auto w-full max-w-[43rem] px-5 sm:px-8`}>
                {c.loading && !snapshot && !c.error && <NovelLoadingPanels label={labels.loading} variant="reader" />}
                {c.error && <div role="alert" className="rounded border p-4">
                    {snapshot ? labels.translationError : labels.loadError}
                    <button type="button" onClick={c.retryLoad} className="ml-3">{labels.retry}</button>
                </div>}
                {snapshot && <>
                    {/* 카쿠요무 고유 ID를 회차 번호로 노출하지 않고 본문 제목을 표시한다. */}
                    <header className="mb-6 space-y-4 border-b border-slate-200 pt-7 pb-5 dark:border-slate-800">
                        {c.platform.toLowerCase() !== "kakuyomu" && (
                            <p className="text-xs font-bold tracking-widest text-indigo-700 dark:text-indigo-300">EPISODE {c.episode}</p>
                        )}
                        <h1 className="text-2xl leading-relaxed font-bold tracking-tight text-balance [overflow-wrap:anywhere] sm:text-3xl">
                            <NovelLocalizedText value={snapshot.title} locale={c.locale} targetLanguage={c.targetLanguage} />
                        </h1>
                        <div className="flex flex-wrap items-center gap-2">
                            <button type="button" onClick={() => setAlternateView(previous => !previous)}
                                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 px-3 text-sm font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">
                                <Languages size={17} aria-hidden="true" />{viewAction}
                            </button>
                            <button type="button" onClick={openListening} aria-haspopup="dialog"
                                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-indigo-50 px-3 text-sm font-semibold text-indigo-800 hover:bg-indigo-100 dark:bg-indigo-950 dark:text-indigo-100">
                                <Headphones size={17} aria-hidden="true" />{labels.openAudio}
                            </button>
                        </div>
                    </header>
                    {/* 계측 데이터는 유지하되 본문 위에 완료 수치나 내부 이력을 노출하지 않는다. */}
                    <span hidden data-testid="novel-translation-state" data-state={snapshot.state} data-target-language={c.targetLanguage}
                        data-completed-segments={snapshot.completedSegments} data-total-segments={snapshot.totalSegments}
                        data-first-source-ms={c.timings.firstSource} data-first-translation-ms={c.timings.firstTranslation}
                        data-translations-50-ms={c.timings.translations50} data-translations-90-ms={c.timings.translations90}
                        data-all-translations-ms={c.timings.allTranslations} data-durable-complete-ms={c.timings.durableComplete}
                        data-durable-observed-ms={c.timings.durableObserved} data-run-trace-id={c.timings.traceId}
                        data-reader-metrics={JSON.stringify(c.timings)} />
                    {c.repairTimings && <span hidden={c.repairTimings.state === "SUCCEEDED"} role={c.repairTimings.state === "SUCCEEDED" ? undefined : "status"}
                        className={c.repairTimings.state === "SUCCEEDED" ? "hidden" : "mb-3 block"}
                        data-testid="novel-repair-state" data-state={c.repairTimings.state} data-repair-metrics={JSON.stringify(c.repairTimings)}>
                        {c.repairTimings.state === "RUNNING" && (c.repairTimings.waitingForJob ? labels.repairWaiting : labels.repairing)}
                        {c.repairTimings.state === "FAILED" && labels.repairError}
                        {c.repairTimings.state !== "SUCCEEDED" && c.repairTimings.errorCode && <span> ({c.repairTimings.errorCode})</span>}
                    </span>}
                    {showTranslationActions && <section className="mb-6 space-y-3" aria-label={labels.translation}>
                        {c.busy && c.repairTimings?.state !== "RUNNING" && <p role="status">{labels.translating}</p>}
                        {canRepair && <button type="button" disabled={c.repairTimings?.state === "RUNNING"} onClick={event => void c.repair(undefined, event.timeStamp)} className="border rounded px-3 py-2">{labels.repairRemaining}</button>}
                        {c.repairTimings?.delayed && c.repairTimings.state === "RUNNING" && <p role="status">{labels.repairDelayed}</p>}
                        {c.busy && snapshot.jobId && <button type="button" onClick={() => void c.cancel()} className="border rounded px-3 py-2">{labels.cancelJob}</button>}
                        {refused && <p role="alert">{labels.refused}</p>}
                        {progressivePartial && <p role="alert">{labels.progressivePartial}</p>}
                    </section>}
                    {!listening && <NovelExpressionReader controller={c} snapshot={snapshot}>
                        <article ref={article} className="space-y-[1em] leading-[2.05] [overflow-wrap:anywhere]" style={{ fontSize: `${c.fontSize}px` }}>
                            {snapshot.segments.map(segment => <NovelSentence key={`${snapshot.revision}:${segment.id}`} segment={segment} locale={c.locale} view={view} targetLanguage={c.targetLanguage}
                                active={c.audio.status === "playing" && c.audio.segmentId === segment.id}
                                repair={(id, clickedAt) => void c.repair(id, clickedAt)} repairing={c.repairTimings?.state === "RUNNING"} repairRequested={c.repairTimings?.targetIds.includes(segment.id)} />)}
                        </article>
                    </NovelExpressionReader>}
                </>}
            </main>
        </div>
        {/* AppShell 포탈의 pointer-events-none에서 소설 하단 조작 영역만 입력을 복원한다. */}
        {snapshot && c.menu.portalElement && createPortal(<div data-novel-dock="" className="pointer-events-auto bg-white dark:bg-zinc-950">
            {/* 재생 의사가 살아 있는 동안은 스크롤로 바를 숨기지 않아 일시정지·정지를 계속 누를 수 있다. */}
            <ReaderPager docked prevIdentifier={snapshot.pagerInfo?.prevIdentifier ?? null} nextIdentifier={snapshot.pagerInfo?.nextIdentifier ?? null}
                isVisible={c.menu.isMenuVisible || activeReading} onPrev={c.onPrev} onNext={c.onNext} onList={c.onList} onRegisterSuccess={c.onRegisterSuccess} fontSize={c.fontSize} setFontSize={c.changeFont}
                openMenuIndicator={activeReading
                    ? <Headphones size={14} aria-hidden="true" className={c.audio.status === "paused" ? "mr-1 text-amber-500" : "mr-1 text-indigo-500 dark:text-indigo-300"} />
                    : null}
                openMenuContent={<button type="button" onClick={openListening}
                    className="flex min-h-11 w-full items-center gap-2 rounded-xl bg-indigo-50 px-3 text-sm font-semibold text-indigo-800 dark:bg-indigo-950 dark:text-indigo-100">
                    <Headphones size={18} aria-hidden="true" />{labels.listeningMode}
                </button>} />
        </div>, c.menu.portalElement)}
        {snapshot && listening && <NovelListeningMode
            controller={c}
            snapshot={snapshot}
            translated={snapshot.segments.some(item => item.status === "SUCCEEDED" && !!novelTranslation(item, c.targetLanguage))}
            openingId={opening?.revision === snapshot.revision ? opening.id : undefined}
            onChooseSource={chooseListeningSource}
            onRememberSource={id => setOpening({ revision: snapshot.revision, id })}
            onClose={closeListening}
        />}
    </>;
}
