import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { Choice } from "@/components/common/Choice";
import { ServiceHeading } from "@/components/service-select/ServiceHeading";
import { useLocale, useTranslations } from "next-intl";
import {
    ArrowRight, LayoutGrid, Crop, Globe, ImagePlus, ScanText, LockKeyhole, Maximize2, Minimize2, Monitor, Pause, Play, Server, Settings2, Square, X,
} from "lucide-react";

import { AdminModelPanel } from "./AdminModelPanel";
import type { ServerSelection } from "./serverTranslator";
import { AreaAiPanel } from "./AreaAiPanel";
import { useAreaAi } from "./useAreaAi";
import { RegionsDialog } from "./RegionsDialog";
import { CropDialog } from "./CropDialog";
import { ModelPanel, ScreenPreferences } from "./ModelPanel";
import { ReadingBoard, type ReadingProps } from "./ReadingBoard";
import { screenCopy } from "./messages";
import { SCREEN_PATH, SCREEN_SETTINGS, WORKER_PATH, translationTarget, type SourceLanguage, type TargetLanguage } from "./model";
import { dimensions, type Source } from "./reader";
import { LayoutPicker, ResultBoard } from "./ResultBoard";
import { autoLayout, type Layout } from "./outputLayout";
import { button, link, muted, panel, primary } from "./styles";
import { useCapture } from "./useCapture";
import { useLibrary } from "./useLibrary";
import { useTranslationsQueue, type LoadedModel } from "./useTranslationsQueue";

// 운영에서 각 서버 경로를 준비한 뒤 빌드 설정으로 따로 노출한다.
const areaAiEnabled = process.env.NEXT_PUBLIC_SCREEN_AREA_AI_ENABLED === "true";
const areaAiAdminOnly = process.env.NEXT_PUBLIC_SCREEN_AREA_AI_ADMIN_ONLY !== "false";
const adminCpuAvailable = process.env.NEXT_PUBLIC_SCREEN_ADMIN_CPU_ENABLED === "true";

// 문서마다 고정된 전체 화면 지원 여부를 초기 서버 마크업과 분리한다.
const subscribe = () => () => undefined;
const fullscreenEnabled = () => Boolean(document.fullscreenEnabled);
const steppedEntry = () => window.location.hash === "#steps";

interface Props {
    account: string;
    login: string;
    admin: boolean;
    settings: boolean;
}

/** 독립적인 읽기와 번역 작업을 같은 계정의 세션 안에서 연결한다. */
export function ScreenDesk({ account, login, admin, settings }: Props) {
    const locale = useLocale();
    const text = screenCopy(locale);
    const [model, setModel] = useState<LoadedModel | null>(null);
    const [server, setServer] = useState<ServerSelection | null>(null);
    const library = useLibrary(account, load, settings, text);
    const { preferences, change, initialized } = library;
    const { sourceLanguage, targetLanguage } = preferences;
    const capture = useCapture(preferences.whole, sourceLanguage);
    const target = sourceLanguage === "auto" ? targetLanguage : "opposite";
    const [frame, setFrame] = useState<Source | null>(null);

    // 서버의 시범 공개 범위와 맞춰 일반 회원의 패널 및 사용량 조회를 함께 끈다.
    const areaAiAvailable = areaAiEnabled && !!login && (admin || !areaAiAdminOnly);
    const [editing, setEditing] = useState(false);
    const rules = capture.rules;
    const [layout, setLayout] = useState<Layout>(autoLayout);
    const [game, setGame] = useState("");
    const [adjusting, setAdjusting] = useState(false);
    const adminServer = adminCpuAvailable && admin && !!login;
    const aiAreas = rules?.filter(a => a.mode === "ai");
    const cpuAreas = rules?.filter(a => a.mode === "server");
    const aiSelected = areaAiAvailable && (rules ? !!aiAreas?.length : !!capture.area);
    const ai = useAreaAi({
        login, session: capture.session,
        selected: aiSelected,
        settings: areaAiAvailable && settings,
        paused: capture.paused || !!frame || editing,
        focus: rules ? capture.phrases.filter(p => p.rule?.mode === "ai") : capture.focus,
        target, readJapanese: capture.readJapanese, text,
    });

    // 선택 영역의 AI 요청과 나머지 기기·서버 번역은 큐와 응답을 공유하지 않는다.
    const eligible = capture.phrases.filter(phrase => translationTarget(phrase.language, target));
    const active = !!capture.type;
    const allowServer = adminServer && active && (rules ? !!cpuAreas?.length : !(ai.enabled && !preferences.whole));
    const scope = [capture.session, target, rules ? "custom" : ai.enabled, preferences.whole].join(":");
    const description = rules ? "serverArea" : ai.enabled ? "serverOutside"
        : capture.area && !preferences.whole ? "serverArea" : "serverAll";

    // 새 배치에서는 서버와 AI의 승인을 각각 다시 받는다. 대기 중인 문구를 기기로 우회하지 않는다.
    const current = allowServer && server?.scope === scope && server.login === login ? server : null;
    if (server && !current) setServer(null);
    const execution = current ?? model;
    const local = rules ? eligible.filter(p => p.rule?.mode === "local")
        : eligible.filter(p => !ai.enabled || p.zone !== "focus");
    const queue = useTranslationsQueue(rules ? model : execution, local, capture.session,
        capture.paused || editing || (!!current && !!frame), capture.readJapanese);
    const remote = useTranslationsQueue(rules ? current : null,
        rules ? eligible.filter(p => p.rule?.mode === "server") : [], capture.session,
        capture.paused || editing, capture.readJapanese);
    const container = useRef<HTMLDivElement>(null);
    const image = useRef<HTMLInputElement>(null);
    const nav = useTranslations("Navigation.panel");
    // 설정에서 명시적으로 연 링크만 단계별 화면으로 시작한다. 저장된 번역 설정은 바꾸지 않는다.
    const fromSettings = useSyncExternalStore(subscribe, steppedEntry, () => false);
    const [mode, setGuided] = useState<boolean | null>(null);
    const guided = mode ?? (!settings && fromSettings);
    const [full, setFull] = useState(false);
    const options = useRef<HTMLDialogElement>(null);
    const [tab, setTab] = useState<"model" | "display" | "ai">("model");
    const immersive = useSyncExternalStore(subscribe, fullscreenEnabled, () => false);
    const quick = !model && library.isolated && library.saved.includes(preferences.model);
    const status = rules && current ? remote.report : queue.report;
    const failed = status.status === "failed" ||
        (status.status.startsWith("server") && status.status !== "serverReady");

    const serverLabel = failed ? "serverStopped" : ai.enabled ? "serverBoth" : "serverReady";

    // 로드 대상을 바꾼 같은 렌더에서 이전 번역을 지운다.
    function load(next: LoadedModel | null) {
        if (!rules) setServer(null);
        queue.reset(next);
        setModel(next);
        if (next) options.current?.close();
    }

    useEffect(() => {
        const sync = () => setFull(document.fullscreenElement === container.current);
        const hide = () => {
            setServer(null);
            setModel(null);
            setFrame(null);
        };
        document.addEventListener("fullscreenchange", sync);
        window.addEventListener("pagehide", hide);
        return () => {
            document.removeEventListener("fullscreenchange", sync);
            window.removeEventListener("pagehide", hide);
        };
    }, []);

    // 읽기 화면만 뷰포트에 고정한다. 종료할 때 앱이 쓰던 스크롤 상태와 위치를 복구한다.
    useLayoutEffect(() => {
        const desk = container.current;
        if (!active || !desk) return;
        const html = document.documentElement;
        const body = document.body;
        const previous = [html.style.overflow, body.style.overflow];
        html.style.overflow = body.style.overflow = "hidden";
        const header = document.querySelector(".tc-top");

        // 기존 앱 헤더는 일반 모드에만 남긴다. 전체 화면 전환과 창 크기 변경 모두 다시 측정한다.
        const measure = () => {
            const bottom = header?.getBoundingClientRect().bottom ?? 68;
            const top = full ? 0 : Math.max(0, Math.min(bottom, 96));
            desk.style.setProperty("--screen-top", top + "px");
        };
        measure();
        const observer = new ResizeObserver(measure);
        if (header) observer.observe(header);
        window.addEventListener("resize", measure);
        return () => {
            observer.disconnect();
            window.removeEventListener("resize", measure);
            html.style.overflow = previous[0];
            body.style.overflow = previous[1];
            desk.style.removeProperty("--screen-top");
        };
    }, [active, full]);

    // 영역 선택 도중 브라우저에서 공유가 끝나면 정지 영상도 버린다.
    if (!active && frame) setFrame(null);
    if (!active && editing) setEditing(false);
    if (!rules && adjusting) setAdjusting(false);

    // 전체 화면 사용을 거절해도 공유 중인 원문과 번역을 보존한다.
    async function toggleFullscreen() {
        try {
            if (full) await document.exitFullscreen();
            else await container.current?.requestFullscreen();
        } catch {
            setFull(false);
        }
    }

    // 자동 감지의 고정 번역 언어는 수동으로 원문을 바꾸더라도 별도로 유지한다.
    const languageControls = (
        <div className="space-y-2">
            <div className="flex flex-wrap items-end gap-2">
                <label className="grid gap-1 text-sm font-semibold">
                    {text("sourceLanguage")}
                    <ScanText size={18} className="b-pair-symbol" aria-hidden />
                    <Choice className={button} value={sourceLanguage} disabled={!initialized || capture.choosing}
                        onChange={event => {
                            const next = event.target.value as SourceLanguage;
                            change({ sourceLanguage: next });
                            capture.switchLanguage(next);
                        }}>
                        <option value="auto">{text("auto")}</option>
                        <option value="ko">{text("ko")}</option>
                        <option value="ja">{text("ja")}</option>
                    </Choice>
                </label>
                <ArrowRight size={16} className="mb-3 text-teal-600" aria-hidden="true" />
                <label className="grid gap-1 text-sm font-semibold">
                    {text("targetLanguage")}
                    <Globe size={18} className="b-pair-symbol" aria-hidden />
                    <Choice className={button}
                        value={sourceLanguage === "auto" ? targetLanguage : sourceLanguage === "ja" ? "ko" : "ja"}
                        disabled={!initialized || sourceLanguage !== "auto"}
                        onChange={event => change({ targetLanguage: event.target.value as TargetLanguage })}>
                        <option value="opposite">{text("opposite")}</option>
                        <option value="ko">{text("ko")}</option>
                        <option value="ja">{text("ja")}</option>
                    </Choice>
                </label>
            </div>
            <p className={muted}>
                {text(sourceLanguage !== "auto" ? "manualHint" : target === "opposite" ? "autoHint" : "fixedHint")}
            </p>
        </div>
    );
    const display = (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-sm font-semibold">
            <label className="flex items-center gap-2">
                <input type="checkbox" checked={preferences.showRuby} disabled={!initialized}
                    onChange={event => change({ showRuby: event.target.checked })} />
                {settings ? (
                    <span>{text("ruby")}<small>{text("rubyHelp")}</small></span>
                ) : text("ruby")}
            </label>
            <label className="flex items-center gap-2">
                {text("font")}
                <input className="w-24" type="range" min={14} max={48} step={2} value={preferences.fontSize}
                    disabled={!initialized} onChange={event => change({ fontSize: Number(event.target.value) })} />
                <span className="w-11 tabular-nums">{preferences.fontSize}px</span>
            </label>
            {(settings || capture.area) && (
                <label className="flex items-center gap-2">
                    <input type="checkbox" disabled={!initialized} checked={preferences.whole} onChange={event => {
                        change({ whole: event.target.checked });
                        if (active) capture.crop(capture.area, event.target.checked);
                    }} />
                    {text("whole")}
                </label>
            )}
        </div>
    );
    const controls = <ModelPanel library={library} settings={settings} loaded={!!model} release={() => load(null)} text={text} />;

    // 로그인 권한, 영역 선택 및 전송 동의는 탭을 닫아도 같은 캡처 세션 안에서만 유효하다.
    function show(tabName: typeof tab) {
        setTab(tabName);
        options.current?.showModal();
    }

    const focusButton = !settings && immersive && (
        <button className={button + " px-3! text-sm"} onClick={() => void toggleFullscreen()}
            aria-label={text(full ? "exit" : "full")} title={text(full ? "exit" : "full")}>
            {full ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            <span className="hidden lg:inline">{text(full ? "exit" : "full")}</span>
        </button>
    );
    const privacy = (
        <footer className={muted + " flex flex-wrap justify-between gap-3"}>
            {text(adminCpuAvailable && admin ? "serverPrivacy" : areaAiAvailable ? "privacy" : "localPrivacy")}
            <a className={link} target="_blank" rel="noreferrer" href={`${WORKER_PATH}/licenses/components.txt`}>
                {text("notices")}
            </a>
        </footer>
    );

    // 화면 공유 중에는 자주 쓰는 조작과 번역 상태만 도구 모음에 남긴다.
    if (active) {
        // 결과 표시만 바꿀 때는 OCR 세대, 승인한 전송 범위와 번역 큐를 건드리지 않는다.
        const positioned = rules && (adjusting || layout.mode === "original");
        const [width, height] = capture.source.current ? dimensions(capture.source.current) : [1, 1];
        const reading: ReadingProps = {
            phrases: capture.phrases, rules, answers: queue.answers,
            serverAnswers: current && rules ? remote.answers : undefined,
            areaAnswers: ai.enabled ? ai.answers : undefined,
            target, preferences, text,
        };
        const idle = !execution && !ai.enabled && library.progress === null;
        const stop = text(capture.type === "image" ? "clear" : "close");
        const appearance = button + " min-h-9! px-2! text-sm";
        const state = library.progress !== null ? library.model.name + " · " + library.progress + "%"
            : failed ? text("change") : idle ? text("readingOnly")
            : current ? text(serverLabel) : ai.enabled ? text("aiLive") : execution?.name;
        return (
            <div ref={container} data-screen-live="" className="b-screen fixed inset-x-0 bottom-0 z-40 flex min-h-0 min-w-0 flex-col gap-2 overflow-hidden bg-slate-50 p-2 text-slate-900 accent-teal-700 dark:bg-slate-950 dark:text-slate-100 sm:px-3"
                style={{ top: "var(--screen-top, 0px)" }}>
                <header data-screen-toolbar="" className="flex shrink-0 flex-wrap items-center gap-1.5">
                    <h1 className="sr-only">{text("title")}</h1>
                    <button className={appearance} onClick={capture.stop} title={stop} aria-label={stop}>
                        <Square size={14} /><span className="hidden xl:inline">{stop}</span>
                    </button>
                    {capture.type === "stream" && (
                        <button className={appearance} onClick={capture.togglePause}
                            aria-label={text(capture.paused ? "resume" : "pause")} title={text(capture.paused ? "resume" : "pause")}>
                            {capture.paused ? <Play size={16} /> : <Pause size={16} />}
                            <span className="hidden xl:inline">{text(capture.paused ? "resume" : "pause")}</span>
                        </button>
                    )}
                    <button data-areas="" disabled={adjusting} className={rules ? primary : appearance} aria-pressed={!!rules}
                        onClick={() => setEditing(true)}>{text("custom")}{rules && " · " + rules.length}</button>
                    {rules ? <button data-auto="" disabled={adjusting} className={appearance} onClick={() => capture.crop(null)}>
                        {text("automatic")}
                    </button> : <button className={primary + " min-h-9! px-3! text-sm"} onClick={() => setFrame(capture.source.current)}
                        title={text("step3")} aria-label={text("step3")}>
                        <Crop size={16} /><span className="hidden md:inline">{text("step3")}</span>
                    </button>}
                    {rules?.some(rule => rule.mode !== "off") && !adjusting && <>
                        <LayoutPicker layout={layout} change={setLayout} text={text} />
                        <button className={appearance} data-edit-output="" onClick={() => setAdjusting(true)}>
                            {text("editLayout")}
                        </button>
                    </>}
                    {capture.area && <button className={appearance} onClick={() => capture.crop(null)}>{text("remove")}</button>}

                    <button data-engine="" className={appearance + (idle || failed ? " text-amber-800! dark:text-amber-200!" : "")}
                        title={idle ? text("engineHint") : text(status.status)} onClick={() => show("model")}>
                        {!current && !ai.enabled && <LockKeyhole size={14} />}{state}
                        {!idle && !failed && !ai.enabled && !current && <span>{text(status.status)}</span>}
                    </button>
                    {allowServer && !current && (
                        <button className={appearance} onClick={() => show("model")}>
                            <Server size={15} />{text("serverChoice")}
                        </button>
                    )}
                    {aiSelected && (
                        <button className={ai.enabled ? primary : appearance} onClick={() => show("ai")} aria-pressed={ai.enabled}>
                            {text("aiTitle")}
                        </button>
                    )}
                    <div className="ml-auto flex items-center gap-1.5">
                        <button className={appearance} onClick={() => show("display")}
                            aria-label={text("readOptions")} title={text("readOptions")}>
                            <Settings2 size={16} /><span className="hidden lg:inline">{text("readOptions")}</span>
                        </button>
                        {focusButton}
                    </div>
                </header>
                {(failed || capture.error || library.error || ai.issue) && (
                    <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">
                        {text(capture.error || library.error || ai.issue || status.status)}
                    </p>
                )}

                {rules && !rules.some(a => a.mode !== "off") ? (
                    <p role="status" className={panel}>{text("noActive")}</p>
                ) : rules && positioned ? (
                    <ResultBoard key={adjusting ? "editing" : "view"} rules={rules} reading={reading}
                        ratio={width > 0 && height > 0 ? width / height : 1} layout={layout}
                        account={account} game={game} editing={adjusting} onCancel={() => setAdjusting(false)}
                        onApply={(next, name) => {
                            setLayout(next);
                            setGame(name);
                            setAdjusting(false);
                        }} />
                ) : capture.phrases.length ? (
                    <ReadingBoard key={capture.session} {...reading} />
                ) : <p role="status" className={panel + " grid min-h-0 flex-1 place-items-center text-center"}>
                    {text(capture.paused ? "paused" : capture.waiting ? "reading" : "empty")}
                </p>}

                {/* 설정과 모델 변경은 읽기 보드를 밀어내지 않는 기본 모달에서 수행한다. */}
                <dialog ref={options} aria-labelledby="screen-options" className="m-auto space-y-3 p-4 backdrop:bg-black/50"
                    style={{ width: "min(56rem, 96dvw)", maxHeight: "94dvh" }}>
                    <div className="flex items-center justify-between gap-2">
                        <h2 className="text-lg font-bold" id="screen-options">
                            {text(tab === "display" ? "readOptions" : tab === "ai" ? "aiTitle" : "choose")}
                        </h2>
                        <button aria-label={text("doneOptions")} className={appearance} onClick={() => options.current?.close()}>
                            <X size={16} />{text("doneOptions")}
                        </button>
                    </div>
                    {tab === "display" ? <>
                        {languageControls}
                        {display}
                        <p className={muted}>{text("fitHint")}</p>
                        <p className={muted}>{text("dragAdjust")}</p>
                    </> : tab === "ai" && aiSelected ? (
                        <>
                            {aiAreas && <p className="font-bold">{aiAreas.map(a => a.name).join(" · ")}</p>}
                            <AreaAiPanel ai={ai} settings={false} paused={capture.paused} text={text} />
                        </>
                    ) : <>
                        {idle && <p className={muted}>{text("engineHint")}</p>}
                        {allowServer && cpuAreas && <p className="font-bold">{cpuAreas.map(a => a.name).join(" · ")}</p>}
                        {allowServer && (
                            <AdminModelPanel current={current} scope={scope} login={login} description={description}
                                blocked={capture.paused || !!frame || library.progress !== null || status.status === "loading"}
                                change={next => { setServer(next); options.current?.close(); }} text={text} />
                        )}
                        {controls}
                        <p className={muted} role="status">
                            {execution && execution.name + " · "}{text(status.status)}
                            {status.layers && ` · ${status.layers}`}
                            {status.ms !== undefined && ` · ${status.ms} ms`}
                        </p>
                    </>}
                    {privacy}
                </dialog>
                {editing && capture.source.current && (
                    <RegionsDialog frame={capture.source.current} initial={rules} account={account}
                        initialGame={rules ? game : ""} initialLayout={rules ? layout : autoLayout}
                        server={adminServer} ai={areaAiAvailable} text={text} onClose={() => setEditing(false)}
                        onApply={(next, position, name) => {
                            setEditing(false);
                            setLayout(position);
                            setGame(name);
                            capture.crop(null, false, next);
                        }} />
                )}
                {frame && (
                    <CropDialog frame={frame} selection={capture.area} text={text} onClose={() => setFrame(null)}
                        onSelect={box => { setFrame(null); capture.crop(box); }} />
                )}
            </div>
        );
    }

    return (
        <div ref={container} className={`b-screen b-screen-start mx-auto flex w-full flex-col gap-4 bg-slate-50 px-4 pb-10 text-slate-900 accent-teal-700 dark:bg-slate-950 dark:text-slate-100 sm:px-7 ${full ? "h-dvh overflow-y-auto pt-5" : "max-w-7xl pt-24"}`}>
            <ServiceHeading title={text(settings ? "settings" : "title")} art={settings ? "tm-user" : "tc-book"}
                description={settings ? text("preferencesIntro") : nav("screenHint")} />
            <div className={settings ? "b-screen-tools b-preference-tools" : "b-screen-tools"}>
                <header className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-3 min-w-0">
                        <span className="tc-screen-badge flex items-center gap-2 rounded-full bg-teal-100 px-3 py-1.5 text-xs font-bold text-teal-900 dark:bg-teal-900 dark:text-teal-100">
                            {!ai.enabled && !current && <LockKeyhole size={13} />}
                            {text(current ? serverLabel : ai.enabled ? "aiLive" : "local")}
                        </span>
                        <a className={link + " flex items-center gap-1"} href={`/${locale}${settings ? "/settings" : SCREEN_SETTINGS}`}>
                            {settings ? <LayoutGrid size={16} aria-hidden /> : <Settings2 size={16} aria-hidden />}
                            {text(settings ? "back" : "settings")}
                        </a>
                        {focusButton}
                    </div>
                </header>

                {settings ? (
                    <a href={`/${locale}${SCREEN_PATH}${guided ? "#steps" : ""}`} className={primary}>
                        <Monitor size={17} aria-hidden />{text("enter")}
                    </a>
                ) : (
                    <div className="tc-tabs">
                        <button type="button" aria-pressed={!guided} onClick={() => setGuided(false)}>{nav("quick")}</button>
                        <button type="button" aria-pressed={guided} onClick={() => setGuided(true)}>{nav("steps")}</button>
                    </div>
                )}
            </div>
            {settings ? <>
                <ScreenPreferences
                    library={library}
                    text={text}
                    guided={guided}
                    onGuidedChange={setGuided}
                    languageControls={languageControls}
                    display={display}
                >
                    {controls}
                </ScreenPreferences>
                {areaAiAvailable && <AreaAiPanel ai={ai} settings paused={false} text={text} />}
            </> : <>
                {quick && !guided && (
                    <section className={panel + " flex flex-wrap items-center justify-between gap-3"}>
                        <div><h2 className="font-bold">{library.model.name} · {preferences.device.toUpperCase()}</h2>
                            <p className={muted}>{text("returnHint")}</p></div>
                        <button className={primary} disabled={capture.choosing || library.progress !== null}
                            onClick={() => { void capture.start(); void library.run("open"); }}>
                            <Play size={16} />{text("restart")}
                        </button>
                    </section>
                )}
                <ol className="b-flow-steps">
                    <li aria-current={!model ? "step" : undefined}><span>1</span>{nav("configure")}</li>
                    <li aria-current={model ? "step" : undefined}><span>2</span>{nav("screen")}</li>
                    <li><span>3</span>{nav("area")}</li>
                </ol>
                <section className="tc-panel b-setup-card">
                    <div className="b-screen-pair">
                        {languageControls}
                    </div>
                    {!guided && quick ? (
                        <details>
                            <summary className="cursor-pointer text-sm font-bold">
                                {execution?.name ?? nav("configure")} · {text("change")}
                                {library.progress !== null && ` · ${library.progress}%`}
                            </summary>
                            <div className="mt-3">{controls}</div>
                        </details>
                    ) : controls}
                </section>

                <section className={panel + " space-y-4"}>
                    <div>
                        <h2 className="font-bold">02 · {text("step2")}</h2>
                        <p className={muted}>{text("startHint")}</p>
                        {adminCpuAvailable && admin && !!login && <p className={muted}>{text("serverHint")}</p>}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <button className={primary} disabled={capture.choosing || !initialized} onClick={() => void capture.start()}>
                            <Monitor size={18} />{text("open")}
                        </button>
                        <button className={button} disabled={capture.choosing || !initialized} onClick={() => image.current?.click()}>
                            <ImagePlus size={17} />{text("file")}
                        </button>
                        <input type="file" accept="image/*" ref={image} hidden onChange={event => {
                            const file = event.target.files?.[0];
                            event.target.value = "";
                            if (file) void capture.start(file);
                        }} />
                    </div>
                    {display}
                    <p role="status" className={failed ? "text-sm text-rose-600 dark:text-rose-300" : muted}>
                        {execution && execution.name + " · "}{text(status.status)}
                        {status.layers && ` · ${status.layers}`}
                        {status.ms !== undefined && ` · ${status.ms} ms`}
                    </p>
                    {capture.error && <p role="alert" className="text-sm text-rose-600 dark:text-rose-300">{text(capture.error)}</p>}
                </section>
                <section className={panel}>
                    <h2 className="font-bold">03 · {text("step3")}</h2>
                    <p className={muted}>{text("cropHint")}</p>
                    <p className={muted}>{text("customIntro")}</p>
                </section>
            </>}
            {privacy}
        </div>
    );
}
