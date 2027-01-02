import type { Rule } from "./regions";
import { useLayoutEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { phraseKey, type Phrase, type Translation, type Zone } from "./engine";
import type { Text } from "./messages";
import { translationTarget, type Preferences, type TargetLanguage } from "./model";
import { JapaneseText } from "./JapaneseText";
import { button } from "./styles";

const order: Zone[] = ["focus", "center", "chat", "quest", "other"];

export type ReadingProps = {
    phrases: Phrase[];
    answers: Map<string, Translation>;
    rules?: Rule[] | null;
    serverAnswers?: Map<string, Translation>;
    areaAnswers?: Map<string, Translation>;
    target: TargetLanguage;
    preferences: Preferences;
    text: Text;
};

/** 자동 배치와 원본 배치가 동일한 모델 결과와 원문 표시 규칙을 사용한다. */
export function ReadingPairs({ items, rule, results, target, preferences, text }: {
    items: Phrase[];
    rule: Rule | null;
    results: Map<string, Translation> | undefined;
    target: TargetLanguage;
    preferences: Preferences;
    text: Text;
}) {
    return <>
        {items.map(item => {
            const key = phraseKey(item);
            const destination = translationTarget(item.language, target);
            const translated = destination && results?.get(key);
            return (
                <div data-reading-pair="" key={key}
                    className="break-inside-avoid border-b border-slate-100 px-1 py-[0.23em] last:border-0 dark:border-slate-800">
                    {(!translated || rule?.original !== false) && <p lang={item.language} className="leading-[1.7]">
                        <span title={text(item.language)} className="mr-2 inline-block align-middle text-[0.55em] font-semibold tracking-wide text-slate-500 dark:text-slate-400">
                            {item.language.toUpperCase()}
                        </span>
                        {item.language === "ja"
                            ? <JapaneseText value={item} enabled={preferences.showRuby} />
                            : item.text}
                    </p>}
                    {translated && destination && (
                        <p lang={destination} data-translation="" className="text-[0.94em] font-bold leading-[1.66] text-blue-800 dark:text-amber-200">
                            {destination === "ja"
                                ? <JapaneseText value={translated} enabled={preferences.showRuby} />
                                : translated.text}
                        </p>
                    )}
                </div>
            );
        })}
    </>;
}

/** 선택한 번역 경로가 비활성인 영역은 다른 경로의 응답으로 대체하지 않는다. */
export function resultFor(rule: Rule, { answers, serverAnswers, areaAnswers }: ReadingProps) {
    if (rule.mode === "local") return answers;
    if (rule.mode === "server") return serverAnswers;
    if (rule.mode === "ai") return areaAnswers;
    return undefined;
}

const gap = 20;
const pagerHeight = 44;

// 실제 줄바꿈과 루비 높이를 포함해 계산한다. 최소 크기에서도 넘칠 때만 페이지를 나눈다.
function fit(view: HTMLDivElement, flow: HTMLDivElement, preferred: number, count: number) {
    const width = view.clientWidth;
    const height = view.clientHeight;
    if (width < 1 || height < 1) return 1;

    // 적은 대사는 넓게 표시한다. 좁은 화면에서는 한 열을 유지한다.
    const columns = Math.max(1, Math.min(6, Math.floor(width / 450), Math.ceil(count / 4)));
    flow.style.columnCount = String(columns);
    flow.style.height = height + "px";

    // 설정한 글자 크기를 상한으로 삼고 번역문이 추가되면 다시 맞춘다.
    const groups = Array.from(flow.querySelectorAll<HTMLElement>("[data-font-cap]"));
    const fits = () => flow.scrollWidth <= width + 1 && flow.scrollHeight <= height + 1;
    const setSize = (px: number) => {
        flow.style.fontSize = px + "px";
        for (const group of groups) {
            group.style.fontSize = Math.min(px, Number(group.dataset.fontCap)) + "px";
        }
    };
    let low = Math.min(14, preferred);
    let high = Math.max(preferred, ...groups.map(group => Number(group.dataset.fontCap)));
    while (low < high) {
        const mid = Math.ceil((low + high) / 2);
        setSize(mid);
        if (fits()) low = mid;
        else high = mid - 1;
    }

    setSize(low);
    if (fits()) {
        // 긴 영역 때문에 작아진 다른 영역을 여유가 허용하는 한 각자의 상한까지 복원한다.
        for (const group of groups) {
            let size = parseFloat(group.style.fontSize);
            let max = Number(group.dataset.fontCap);
            while (size < max) {
                const mid = Math.ceil((size + max) / 2);
                group.style.fontSize = mid + "px";
                if (fits()) size = mid;
                else max = mid - 1;
            }
            group.style.fontSize = size + "px";
        }
        return 1;
    }
    flow.style.height = Math.max(1, height - pagerHeight) + "px";
    return Math.max(2, Math.ceil((flow.scrollWidth + gap - 1) / (width + gap)));
}

/** 원문과 번역문을 한 쌍으로 유지하고 영역 순서대로 화면 높이에 맞는 열을 채운다. */
export function ReadingBoard(props: ReadingProps) {
    const { phrases, answers, areaAnswers, serverAnswers, rules, target, preferences, text } = props;
    const view = useRef<HTMLDivElement>(null);
    const flow = useRef<HTMLDivElement>(null);
    const [pages, setPages] = useState(1);
    const [page, setPage] = useState(0);
    const groups: (Zone | Rule)[] = rules ?? order;
    const visible = Math.min(page, pages - 1);

    // 영상과 모델을 다시 시작하지 않고 글꼴 로딩, 창 크기, 인식·번역 결과 변화만 반영한다.
    useLayoutEffect(() => {
        const outer = view.current;
        const inner = flow.current;
        if (!outer || !inner) return;
        let alive = true;

        // 한 프레임에 여러 결과가 도착해도 최신 본문만 측정한다.
        const measure = () => {
            if (!alive) return;
            const total = fit(outer, inner, preferences.fontSize, phrases.length);
            setPages(total);
            setPage(current => Math.min(current, total - 1));
        };
        const observer = new ResizeObserver(measure);
        observer.observe(outer);
        document.fonts.addEventListener("loadingdone", measure);
        const frame = requestAnimationFrame(measure);
        return () => {
            alive = false;
            cancelAnimationFrame(frame);
            observer.disconnect();
            document.fonts.removeEventListener("loadingdone", measure);
        };
    }, [phrases, answers, areaAnswers, serverAnswers, rules, target, preferences.fontSize, preferences.showRuby, text]);

    return (
        <div data-reading-board="" className="relative min-h-0 min-w-0 flex-1 overflow-hidden rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
            <div ref={view} className="absolute inset-3 min-w-0 overflow-hidden">
                <div ref={flow} data-reading-flow="" className="h-full w-full [overflow-wrap:anywhere]"
                    style={{ columnGap: gap, columnFill: "balance", columnRule: "1px solid var(--tc-ocean-border)",
                        transform: `translateX(calc(${-visible * 100}% - ${visible * gap}px))` }}>
                    {groups.map(group => {
                        const rule = typeof group === "string" ? null : group;
                        const zone = typeof group === "string" ? group : "focus";
                        const items = phrases.filter(item => rule ? item.rule?.id === rule.id : item.zone === zone);
                        if (!items.length) return null;
                        const ai = (rule ? rule.mode === "ai" : zone === "focus") && areaAnswers;
                        const results = rule ? resultFor(rule, props) : ai || answers;

                        return (
                            <section key={rule?.id ?? zone} data-zone={rule?.id ?? zone} data-font-cap={rule ? rule.font || preferences.fontSize : undefined}>
                                <h2 className="mb-1 flex break-after-avoid items-center gap-2 rounded-lg bg-teal-50 px-2 py-1 text-sm font-bold text-teal-800 dark:bg-teal-950 dark:text-teal-200">
                                    {rule?.name ?? text(zone)}{ai && " · AI"}
                                    {rule?.mode === "server" && serverAnswers && " · CPU"}
                                    {rule && rule.mode !== "ruby" && !results && " · " + text("customSaved")}
                                    <span className="text-xs font-normal tabular-nums">{items.length}</span>
                                </h2>
                                <ReadingPairs items={items} rule={rule} results={results}
                                    target={target} preferences={preferences} text={text} />
                            </section>
                        );
                    })}
                </div>
                {pages > 1 && (
                    <div className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-4" style={{ height: pagerHeight }}>
                        <button className={button} disabled={!visible} aria-label={text("prevPage")}
                            onClick={() => setPage(visible - 1)}><ChevronLeft size={16} /></button>
                        <span aria-live="polite" className="text-sm tabular-nums">{visible + 1} / {pages}</span>
                        <button className={button} disabled={visible >= pages - 1} aria-label={text("nextPage")}
                            onClick={() => setPage(visible + 1)}><ChevronRight size={16} /></button>
                    </div>
                )}
            </div>
        </div>
    );
}
