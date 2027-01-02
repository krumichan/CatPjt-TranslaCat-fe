import { useLayoutEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Expand } from "lucide-react";

import { ReadingPairs, resultFor, type ReadingProps } from "./ReadingBoard";
import type { Rule } from "./regions";

type Props = {
    rule: Rule;
    reading: ReadingProps;
    editing: boolean;
    expand: () => void;
};

// 실제 루비와 번역문의 줄바꿈을 측정해 영역 안에 들어가는 가장 큰 글꼴을 찾는다.
function measure(view: HTMLDivElement, flow: HTMLDivElement, cap: number) {
    const width = view.clientWidth;
    const height = view.clientHeight;
    if (!width || !height) return { pages: 1, compact: true };

    // 최소 크기로도 긴 문장은 가로 열을 한 장씩 넘긴다. 열의 일부가 잘리면 확대 읽기로 전환한다.
    let low = 12;
    let high = cap;
    while (low < high) {
        const mid = Math.ceil((low + high) / 2);
        flow.style.fontSize = mid + "px";
        if (flow.scrollWidth <= width + 1 && flow.scrollHeight <= height + 1) low = mid;
        else high = mid - 1;
    }
    flow.style.fontSize = low + "px";
    const pages = Math.max(1, Math.ceil((flow.scrollWidth - 1) / width));
    const compact = width < 42 || height < 29 || flow.scrollHeight > height + 1 ||
        (pages > 1 && (width < 150 || height < 52));
    return { pages, compact };
}

/** 현재 영역의 결과만 맞춘다. 확대와 페이지 전환은 모델이나 인식 상태를 바꾸지 않는다. */
export function ResultTile({ rule, reading, editing, expand }: Props) {
    const { phrases, preferences, target, text } = reading;
    const items = phrases.filter(item => item.rule?.id === rule.id);
    const results = resultFor(rule, reading);
    const cap = rule.font || preferences.fontSize;
    const tile = useRef<HTMLDivElement>(null);
    const view = useRef<HTMLDivElement>(null);
    const flow = useRef<HTMLDivElement>(null);
    const [page, setPage] = useState(0);
    const [size, setSize] = useState({ pages: 1, compact: false });
    const visible = Math.min(page, size.pages - 1);
    const zoom = rule.name + " · " + text("outputZoom");
    const route = rule.mode === "ai" || rule.mode === "server"
        ? " · " + (results ? (rule.mode === "ai" ? "AI" : "CPU") : text("customSaved")) : "";

    // 결과가 바뀌거나 창·글꼴·상자 크기가 달라지면 로컬 DOM만 다시 측정한다.
    useLayoutEffect(() => {
        const root = tile.current;
        const outer = view.current;
        const inner = flow.current;
        if (!root || !outer || !inner) return;
        const fit = () => {
            // 한 줄 높이의 자막은 제목 공간까지 본문으로 사용한다.
            root.dataset.short = String(root.clientHeight < 64);
            const next = measure(outer, inner, cap);
            setSize(old => old.pages === next.pages && old.compact === next.compact ? old : next);
            setPage(old => Math.min(old, next.pages - 1));
        };
        fit();
        const observer = new ResizeObserver(fit);
        observer.observe(root);
        document.fonts.addEventListener("loadingdone", fit);
        return () => {
            observer.disconnect();
            document.fonts.removeEventListener("loadingdone", fit);
        };
    }, [cap, phrases, results, preferences.showRuby, rule, target]);

    return (
        <div ref={tile} className="group/tile relative flex h-full min-w-0 flex-col overflow-hidden rounded-lg bg-white dark:bg-slate-900">
            <header className="flex h-7 shrink-0 group-data-[short=true]/tile:hidden items-center bg-teal-50 px-1 text-xs font-bold text-teal-900 dark:bg-teal-950 dark:text-teal-100">
                <button type="button" data-output-zoom="" disabled={editing || size.compact} className="flex h-full min-w-0 flex-1 items-center gap-1"
                    aria-label={zoom} title={zoom} onClick={expand}>
                    <span className="shrink-0">{rule.id}</span>
                    <span className="truncate">{rule.name}{route}</span>
                    <Expand size={13} className="shrink-0" aria-hidden="true" />
                </button>
                {!editing && !size.compact && size.pages > 1 && (
                    <div className="flex shrink-0 items-center tabular-nums">
                        <button type="button" className="p-1 disabled:opacity-30" aria-label={text("prevPage")}
                            onClick={() => setPage(visible - 1)} disabled={!visible}><ChevronLeft size={15} /></button>
                        <span data-output-page="">{visible + 1}/{size.pages}</span>
                        <button type="button" className="p-1 disabled:opacity-30" aria-label={text("nextPage")}
                            onClick={() => setPage(visible + 1)} disabled={visible + 1 >= size.pages}><ChevronRight size={15} /></button>
                    </div>
                )}
            </header>
            <div ref={view} className="relative min-h-0 flex-1 overflow-hidden">
                <div data-output-flow="" ref={flow} className="h-full w-full [overflow-wrap:anywhere]"
                    style={{ columnCount: 1, columnFill: "auto", columnGap: 0,
                        visibility: size.compact ? "hidden" : "visible", transform: `translateX(-${visible * 100}%)` }}>
                    <ReadingPairs items={items} rule={rule} results={results} target={target} preferences={preferences} text={text} />
                    {!items.length && <span className="px-1 text-xs text-slate-500">{text("empty")}</span>}
                </div>
            </div>
            {!size.compact && !editing && <button type="button" title={zoom} aria-label={zoom} onClick={expand}
                className="absolute inset-0 hidden cursor-zoom-in group-data-[short=true]/tile:block" />}
            {size.compact && !editing && (
                <button type="button" data-output-compact="" title={zoom} aria-label={zoom} onClick={expand}
                    className="absolute inset-0 flex items-center justify-center gap-1 overflow-hidden bg-teal-50 text-xs font-semibold text-teal-900 dark:bg-teal-950 dark:text-teal-100">
                    <span>{rule.id}</span><span className="truncate">{rule.name}</span><Expand size={13} aria-hidden="true" />
                </button>
            )}
        </div>
    );
}
