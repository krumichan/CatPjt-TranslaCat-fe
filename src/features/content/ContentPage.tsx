"use client";

import { ArrowRight, Check, Copy as CopyIcon, Languages, LoaderCircle, Trash2 } from "lucide-react";
import { useSession } from "next-auth/react";
import { useLocale } from "next-intl";
import { Fragment, useEffect, useRef, useState } from "react";

import { isTerminalAuthError } from "@/lib/authError";
import { Link } from "@/navigation";

import { contentCopy, type Copy } from "./messages";
import { CONTENT_PATH, fullTranslation, languages, styles, type Draft, type Result } from "./model";
import { useTranslation } from "./useTranslation";

const button = "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-3 text-sm font-semibold hover:bg-slate-100 disabled:opacity-45 dark:hover:bg-slate-800";
const primary = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-50 dark:bg-blue-600";
const panel = "flex min-w-0 flex-col rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900";
const bar = "flex min-h-14 flex-wrap items-center justify-between gap-1 border-b border-slate-200 px-4 py-2 dark:border-slate-700";
const prose = "min-h-56 w-full flex-1 whitespace-pre-wrap p-5 text-base leading-8 [overflow-wrap:anywhere] lg:min-h-72";
const muted = "text-sm leading-6 text-slate-600 dark:text-slate-300";

/** 소유 계정이 바뀌면 화면과 실행 상태를 함께 폐기한다. */
export function ContentPage() {
    const locale = useLocale();
    const copy = contentCopy(locale);
    const { data, status } = useSession();
    const owner = status === "authenticated" && !isTerminalAuthError(data?.error)
        ? data?.loginSessionId : undefined;

    return (
        <section className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 pb-14 pt-24 text-slate-900 sm:px-8 dark:text-slate-100">
            <header className="flex items-center gap-4">
                <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200">
                    <Languages aria-hidden="true" />
                </span>
                <div>
                    <h1 className="text-2xl font-black tracking-tight sm:text-3xl">{copy.title}</h1>
                    <p className={muted}>{copy.description}</p>
                </div>
            </header>
            {status === "loading" ? <p role="status">{copy.loading}</p> : owner ? (
                <Workspace key={owner + ":" + locale} owner={owner} locale={locale} copy={copy} />
            ) : (
                <Link className={primary + " self-start"}
                    href={{ pathname: "/login", query: { callbackUrl: "/" + locale + CONTENT_PATH } }}>
                    {copy.login}
                </Link>
            )}
        </section>
    );
}

// 화면 언어와 관계없이 UTC 자정과 제한 종료 시각을 브라우저의 시간대로 표시한다.
function localTime(timestamp: number, locale: string) {
    return new Intl.DateTimeFormat(locale === "learning" ? "ja" : locale, {
        month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit",
    }).format(timestamp);
}

// 초기 서버 렌더링과 시간대가 다른 경우 브라우저에서만 현지 시각을 계산한다.
function DailyReset({ locale }: { locale: string }) {
    const [reset, setReset] = useState("");
    useEffect(() => {
        let timer: ReturnType<typeof setTimeout>;
        // 페이지를 오래 열어 둔 경우 다음 UTC 날짜로 갱신한다.
        function refresh() {
            const next = new Date().setUTCHours(24, 0, 0, 0);
            setReset(localTime(next, locale));
            timer = setTimeout(refresh, Math.max(1000, next - Date.now()));
        }
        refresh();
        return () => clearTimeout(timer);
    }, [locale]);
    return <>{reset}</>;
}

// 편집, 전송, 결과 선택을 한 판으로 묶고 키보드 단축키는 IME 확정 이후에만 받는다.
function Workspace({ owner, locale, copy }: { owner: string; locale: string; copy: Copy }) {
    const state = useTranslation(owner, locale);
    const { draft, plan, result, active, busy, pause, invalid, edit, setActive, notice, submit } = state;
    const editor = useRef<HTMLTextAreaElement>(null);
    const status = busy ? copy.working : invalid ? copy[invalid] : notice ? copy[notice]
        : result ? state.partial ? copy.partial : copy.done : "";
    const paired = { chars: plan.chars, active, setActive, copy };

    // 각 선택기는 화면에 표시한 값만 허용한다.
    function choice<K extends Exclude<keyof Draft, "text">>(field: K, label: string, options: readonly Draft[K][]) {
        return (
            <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                {label}
                <select value={draft[field]} aria-label={label} name={field}
                    className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base font-medium text-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                    onChange={event => edit({ [field]: event.target.value })}>
                    {options.map(key => <option key={key} value={key}>{copy[key]}</option>)}
                </select>
            </label>
        );
    }

    return (
        <div className="flex flex-col gap-4" onKeyDown={event => {
            if (event.key === "Enter" && (event.ctrlKey || event.metaKey) && !event.repeat
                && !event.nativeEvent.isComposing && event.nativeEvent.keyCode !== 229) {
                event.preventDefault();
                void submit();
            }
        }}>
            <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2 sm:grid-cols-[1fr_auto_1fr_1fr] sm:gap-4">
                {choice("sourceLanguage", copy.from, ["auto", ...languages])}
                <ArrowRight aria-hidden="true" className="mb-3 size-5 text-slate-400" />
                {choice("targetLanguage", copy.to, languages)}
                <div className="col-span-3 sm:col-span-1">{choice("style", copy.style, styles)}</div>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
                <section className={panel} aria-label={copy.source}>
                    <div className={bar}>
                        <h2 className="font-bold">{copy.source}
                            {result?.detectedLanguage && <span className={muted}> · {copy[result.detectedLanguage]}</span>}
                        </h2>
                        <div className="flex flex-wrap">
                            {result && <button className={button} onClick={() => {
                                edit({});
                                requestAnimationFrame(() => editor.current?.focus());
                            }}>{copy.edit}</button>}
                            <button className={button} onClick={state.clear} disabled={!draft.text}>
                                <Trash2 className="size-4" aria-hidden="true" />{copy.clear}
                            </button>
                        </div>
                    </div>
                    {result ? <Passages {...paired} result={result} original /> : (
                        <textarea ref={editor} value={draft.text} autoComplete="off" spellCheck={false}
                            aria-label={copy.source} aria-invalid={!!invalid} aria-describedby="content-count content-policy"
                            placeholder={copy.paste} onChange={event => edit({ text: event.target.value })}
                            className={prose + " resize-y bg-transparent outline-blue-600 placeholder:text-slate-500"} />
                    )}
                    <div id="content-count" className="flex flex-wrap gap-x-4 gap-y-1 p-4 text-xs tabular-nums text-slate-500 dark:text-slate-300">
                        <span>{copy.characters} {plan.chars.length.toLocaleString("en")} / 5,000</span>
                        {!plan.error || plan.spans.length > 0 ? <>
                            <span>{copy.sections} {plan.spans.length} / 128</span>
                            <span>{copy.batches} {plan.batches} / 8</span>
                        </> : null}
                    </div>
                </section>
                <section className={panel} aria-label={copy.target} aria-busy={busy}>
                    <div className={bar}>
                        <h2 className="font-bold">{copy.target}</h2>
                        {result && !state.partial && <Check className="size-5 text-emerald-600" aria-hidden="true" />}
                    </div>
                    {result ? (
                        <Translation {...paired} result={result} disabled={state.disabled} retry={submit} />
                    ) : (
                        <p className={prose + " text-slate-500 dark:text-slate-400"}>
                            {busy ? copy.working : copy.empty}
                        </p>
                    )}
                </section>
            </div>

            <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                <div id="content-policy" className={muted}>
                    <p>{copy.privacy}</p>
                    <p className="mt-1 text-xs">{copy.limit} · {copy.reset} <DailyReset locale={locale} /></p>
                    <p role="status" className="mt-2 font-semibold">
                        {status}
                        {pause && <> {copy.wait} {localTime(pause.until, locale)} (Retry-After {pause.seconds}s)</>}
                    </p>
                </div>
                {busy ? (
                    <button className={primary + " shrink-0"} onClick={state.cancel}>
                        <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />{copy.cancel}
                    </button>
                ) : (
                    <button className={primary + " shrink-0"} onClick={() => void submit()}
                        disabled={state.disabled || state.partial} aria-keyshortcuts="Control+Enter Meta+Enter">
                        {result ? copy.again : copy.translate}
                        <kbd className="hidden rounded border border-white/40 px-1.5 text-xs lg:inline" aria-hidden="true">Ctrl / ⌘ ↵</kbd>
                    </button>
                )}
            </div>
        </div>
    );
}

type Pair = {
    chars: string[]; result: Result; active: number; setActive: (index: number) => void; copy: Copy;
};

// 원문과 번역문을 같은 위치로 나누되 공백과 개행은 원래 위치에 한 번만 둔다.
function Passages({ chars, result, active, setActive, original }: Pair & { original?: boolean }) {
    return (
        <div className={prose} data-content-view={original ? "original" : "translated"}>
            {result.segments.map(({ id, start, end, state, translation }, index) => (
                <Fragment key={id}>
                    {chars.slice(result.segments[index - 1]?.end ?? 0, start).join("")}
                    <span tabIndex={0} data-failed={state === "failed" || undefined}
                        onFocus={() => setActive(index)} onClick={() => setActive(index)}
                        className={"rounded-sm outline-blue-500 " + (state === "failed"
                            ? "bg-amber-100 underline decoration-dotted dark:bg-amber-950"
                            : active === index ? "bg-blue-100 dark:bg-blue-900" : "")}>
                        {original || translation === null ? chars.slice(start, end).join("") : translation}
                    </span>
                </Fragment>
            ))}
            {chars.slice(result.segments.at(-1)?.end).join("")}
        </div>
    );
}

// 표시는 원문을 포함할 수 있지만 복사는 성공한 번역문 영역으로 제한한다.
function Translation(props: Pair & { disabled: boolean; retry: (index: number) => void }) {
    const { copy, chars, result } = props;
    const output = useRef<HTMLDivElement>(null);
    const [feedback, setFeedback] = useState("");
    const full = fullTranslation(chars, result);

    // 안내나 실패 위치를 걸친 선택, 다른 화면의 선택은 클립보드에 넣지 않는다.
    async function write(selected: boolean) {
        let text = full;
        if (selected) {
            const selection = window.getSelection();
            const range = selection?.rangeCount === 1 ? selection.getRangeAt(0) : null;
            const view = output.current;
            if (!range || range.collapsed || !view?.contains(range.commonAncestorContainer)
                || Array.from(view.querySelectorAll("[data-failed]")).some(item => range.intersectsNode(item))) {
                setFeedback(copy.select);
                return;
            }
            text = range.toString();
        }
        if (!text) return;

        try {
            await navigator.clipboard.writeText(text);
            setFeedback(copy.copied);
        } catch {
            setFeedback(copy.manual);
        }
    }

    return (
        <>
            <div className="flex flex-1 flex-col" ref={output}><Passages {...props} /></div>
            <div className="flex flex-col gap-2 px-4 text-sm">
                {[...new Set(result.warnings.map(warning => warning.code))].map(code =>
                    <p className={muted} key={code}>{copy[code]}</p>)}
                {result.segments.map((segment, index) => segment.error && (
                    <div key={segment.id} className="rounded-xl bg-amber-50 p-3 text-amber-950 dark:bg-amber-950 dark:text-amber-100">
                        <p>{copy.sections} {index + 1} · {copy[segment.error]}</p>
                        {segment.error === "TEMPORARILY_UNAVAILABLE" && (
                            <button className={button + " underline"} disabled={props.disabled}
                                onClick={() => props.retry(index)}>{copy.retry}</button>
                        )}
                    </div>
                ))}
            </div>
            <div className="flex flex-wrap items-center justify-end gap-1 p-3">
                <span className="mr-auto text-xs" role="status">{feedback}</span>
                <button className={button} onMouseDown={event => event.preventDefault()}
                    onClick={() => void write(true)}>{copy.copySelection}</button>
                <button className={button} disabled={full === null} onClick={() => void write(false)}>
                    <CopyIcon aria-hidden="true" className="size-4" />{copy.copyAll}
                </button>
            </div>
        </>
    );
}
