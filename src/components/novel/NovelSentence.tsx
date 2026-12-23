"use client";

import { useEffect, useRef } from "react";
import { readerLabels } from "@/features/novel/readerLabels";
import NovelSourceText from "@/components/novel/NovelSourceText";
import type { NovelSegment } from "@/types/novel/reader";
import { novelTranslation, type NovelTargetLanguage } from "@/features/novel/translationLanguage";

interface Props {
    segment: NovelSegment;
    view: "ja" | "ko" | "parallel";
    locale: string;
    targetLanguage?: NovelTargetLanguage;
    active: boolean;
    onJump?: (id: string) => void;
    listening?: boolean;
    startHere?: boolean;
    repair?: (id: string, clickedAt: number) => void;
    repairing?: boolean;
    repairRequested?: boolean;
}

/** 한 문장의 원문·번역 및 재생 선택 상태를 표시한다.
 * 이동 콜백이 있으면 문장을 선택할 수 있고, 복구는 본문이 있는 실패 문장에만 요청한다.
 */
export default function NovelSentence({
    segment,
    view,
    locale,
    targetLanguage = "ko",
    active,
    onJump,
    listening,
    startHere,
    repair,
    repairing,
    repairRequested
}: Props) {
    const labels = readerLabels(locale, targetLanguage);
    const translation = novelTranslation(segment, targetLanguage);
    const translated = segment.status === "SUCCEEDED" && translation !== null;
    // 원문 개행의 위치는 남기되 번역할 본문이 없는 단위에는 대기·실패·복구 조작을 붙이지 않는다.
    const hasSourceText = segment.plainJa.trim().length > 0;
    const repairButton = useRef<HTMLButtonElement>(null);
    const requestedHere = useRef(false);


    // 복구 결과로 버튼 상태가 바뀐 다음에도 사용자가 이동한 포커스는 유지한다.
    useEffect(() => {
        // 사용자가 누른 복구 버튼이 완료 상태로 바뀔 때, 리렌더가 지운 키보드 focus만 복원한다.
        if (!requestedHere.current || !repairRequested || segment.status !== "SUCCEEDED") return;
        requestedHere.current = false;
        if (document.activeElement === document.body || !document.activeElement?.isConnected) {
            repairButton.current?.focus({ preventScroll: true });
        }
    }, [repairRequested, segment.status]);

    return <div id={`novel-segment-${segment.id}`} data-testid="novel-sentence" data-segment-id={segment.id}
        data-active={active} data-status={segment.status} aria-current={active ? "true" : undefined}
        className={`relative scroll-mt-36 rounded-2xl ${listening ? "border-l-4 px-3 py-3 sm:px-4" : ""} ${
            listening ? active
                ? "border-indigo-600 bg-indigo-100 font-semibold text-indigo-950 dark:border-indigo-400 dark:bg-indigo-950 dark:text-indigo-50"
                : startHere ? "border-indigo-400 bg-indigo-50 text-indigo-950 dark:bg-indigo-950/60 dark:text-indigo-100"
                : "border-transparent text-slate-600 hover:bg-indigo-50 dark:text-slate-300 dark:hover:bg-indigo-950/50"
                : active ? "bg-orange-100 dark:bg-orange-950 ring-2 ring-orange-400" : ""
        }`}>
        <div className={`whitespace-pre-wrap ${onJump && hasSourceText ? "cursor-pointer rounded focus-visible:outline-2 focus-visible:outline-indigo-500" : ""}`}
            role={onJump && hasSourceText ? "button" : undefined}
            tabIndex={onJump && hasSourceText ? 0 : undefined}
            title={onJump && hasSourceText ? labels.jumpToSentence : undefined}
            onClick={onJump && hasSourceText ? () => {
                if (window.getSelection()?.isCollapsed === false) return;
                onJump(segment.id);
            } : undefined}
            onKeyDown={onJump && hasSourceText ? event => {
                if (event.key !== "Enter" && event.key !== " ") return;
                event.preventDefault();
                onJump(segment.id);
            } : undefined}>
            {(!hasSourceText || view !== "ko" || !translated) && <p lang="ja" data-novel-source={segment.id} className="font-ja cursor-text select-text"><NovelSourceText segment={segment} /></p>}
            {hasSourceText && view !== "ja" && translated && <p lang={targetLanguage} className={`${targetLanguage === "ko" ? "font-novel-ko" : ""} ${view === "parallel" ? "mt-1.5 text-[0.93em] text-zinc-700 dark:text-zinc-300" : ""}`}>{translation}</p>}
            {hasSourceText && view !== "ja" && !translated && <span className="block text-xs text-amber-700 dark:text-amber-300">{segment.status === "FAILED" ? labels.failed : labels.sourceOnly}</span>}
        </div>
        {/* 비활성 상태도 같은 버튼을 유지해 복구 중/완료 후 키보드 focus를 잃지 않는다. */}
        {hasSourceText && (repairRequested || segment.status === "FAILED") && !segment.errorCode?.includes("REFUSAL") && repair && <button ref={repairButton} type="button" aria-disabled={repairing || segment.status !== "FAILED"}
            onClick={event => {
                if (repairing || segment.status !== "FAILED") return;
                requestedHere.current = true;
                repair(segment.id, event.timeStamp);
            }} className="border rounded px-2 py-1 text-sm">{segment.status === "SUCCEEDED" ? labels.repairDone : labels.repair}</button>}
    </div>;
}
