import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Choice } from "@/components/common/Choice";
import { ServiceHeading } from "@/components/service-select/ServiceHeading";
import { useLocale, useTranslations } from "next-intl";
import {
    ArrowRight, Crop, ImagePlus, LockKeyhole, Maximize2, Minimize2, Monitor, Pause, Play, Settings2, Square,
} from "lucide-react";

import { AdminModelPanel } from "./AdminModelPanel";
import type { ServerSelection } from "./serverTranslator";
import { AreaAiPanel } from "./AreaAiPanel";
import { useAreaAi } from "./useAreaAi";
import { CropDialog } from "./CropDialog";
import { ModelPanel } from "./ModelPanel";
import { ReadingBoard } from "./ReadingBoard";
import { screenCopy } from "./messages";
import { SCREEN_PATH, SCREEN_SETTINGS, WORKER_PATH, translationTarget, type SourceLanguage, type TargetLanguage } from "./model";
import type { Source } from "./reader";
import { button, link, muted, panel, primary } from "./styles";
import { useCapture } from "./useCapture";
import { useLibrary } from "./useLibrary";
import { useTranslationsQueue, type LoadedModel } from "./useTranslationsQueue";

// 운영에서 각 서버 경로를 준비한 뒤 빌드 설정으로 따로 노출한다.
const areaAiAvailable = process.env.NEXT_PUBLIC_SCREEN_AREA_AI_ENABLED === "true";
const adminCpuAvailable = process.env.NEXT_PUBLIC_SCREEN_ADMIN_CPU_ENABLED === "true";

// 문서마다 고정된 전체 화면 지원 여부를 초기 서버 마크업과 분리한다.
const subscribe = () => () => undefined;
const fullscreenEnabled = () => Boolean(document.fullscreenEnabled);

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
    const ai = useAreaAi({
        login, session: capture.session,
        selected: areaAiAvailable && !!capture.area,
        settings: areaAiAvailable && settings,
        paused: capture.paused || !!frame, focus: capture.focus, target, readJapanese: capture.readJapanese, text,
    });

    // 선택 영역의 AI 요청과 나머지 기기·서버 번역은 큐와 응답을 공유하지 않는다.
    const eligible = capture.phrases.filter(phrase =>
        (!ai.enabled || phrase.zone !== "focus") && translationTarget(phrase.language, target));
    const active = !!capture.type;
    const allowServer = adminCpuAvailable && admin && !!login && active &&
        !(ai.enabled && !preferences.whole);
    const scope = [capture.session, target, ai.enabled, preferences.whole].join(":");
    const description = ai.enabled ? "serverOutside" : capture.area && !preferences.whole ? "serverArea" : "serverAll";

    // 승인 범위가 달라진 첫 렌더부터 서버 큐를 분리하고 기존 기기 모델로 돌아간다.
    const current = allowServer && server?.scope === scope && server.login === login ? server : null;
    if (server && !current) setServer(null);
    const execution = current ?? model;
    const queue = useTranslationsQueue(execution, eligible, capture.session,
        capture.paused || (!!current && !!frame), capture.readJapanese);
    const container = useRef<HTMLDivElement>(null);
    const image = useRef<HTMLInputElement>(null);
    const nav = useTranslations("Navigation.panel");
    const [guided, setGuided] = useState(false);
    const [full, setFull] = useState(false);
    const immersive = useSyncExternalStore(subscribe, fullscreenEnabled, () => false);
    const quick = !model && library.isolated && library.saved.includes(preferences.model);
    const status = queue.report;
    const failed = status.status === "failed" ||
        (status.status.startsWith("server") && status.status !== "serverReady");

    const serverLabel = failed ? "serverStopped" : ai.enabled ? "serverBoth" : "serverReady";

    // 로드 대상을 바꾼 같은 렌더에서 이전 번역을 지운다.
    function load(next: LoadedModel | null) {
        setServer(null);
        queue.reset(next);
        setModel(next);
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

    // 영역 선택 도중 브라우저에서 공유가 끝나면 정지 영상도 버린다.
    if (!active && frame) setFrame(null);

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
                {text("ruby")}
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

    return (
        <div ref={container} className={`b-screen mx-auto flex w-full flex-col gap-4 bg-slate-50 px-4 pb-10 text-slate-900 accent-teal-700 dark:bg-slate-950 dark:text-slate-100 sm:px-7 ${full ? "h-dvh overflow-y-auto pt-5" : "max-w-7xl pt-24"}`}>
            {!active && <ServiceHeading title={text(settings ? "settings" : "title")} art="tm-toon"
                description={text("intro")} />}
            <header className="flex flex-wrap items-center justify-between gap-3">
                {active && <div>
                    <h1 className="flex items-center gap-3 text-2xl font-black tracking-tight">
                        <Monitor className="text-teal-700 dark:text-teal-300" />
                        {text(settings ? "settings" : "title")}
                    </h1>
                </div>}
                <div className="flex flex-wrap items-center gap-3">
                    <span className="tc-screen-badge flex items-center gap-2 rounded-full bg-teal-100 px-3 py-1.5 text-xs font-bold text-teal-900 dark:bg-teal-900 dark:text-teal-100">
                        {!ai.enabled && !current && <LockKeyhole size={13} />}
                        {text(current ? serverLabel : ai.enabled ? "aiLive" : "local")}
                    </span>
                    {!active && <a className={link + " flex items-center gap-1"} href={`/${locale}${settings ? "/settings" : SCREEN_SETTINGS}`}>
                        <Settings2 size={16} />{text(settings ? "back" : "settings")}
                    </a>}
                    {!settings && immersive && (
                        <button className={button} onClick={() => void toggleFullscreen()}>
                            {full ? <Minimize2 size={15} /> : <Maximize2 size={15} />}{text(full ? "exit" : "full")}
                        </button>
                    )}
                </div>
            </header>

            {!active && !settings && (
                <div className="tc-tabs">
                    <button type="button" aria-pressed={!guided} onClick={() => setGuided(false)}>{nav("quick")}</button>
                    <button type="button" aria-pressed={guided} onClick={() => setGuided(true)}>{nav("steps")}</button>
                </div>
            )}
            {settings ? <>
                {controls}
                {areaAiAvailable && <AreaAiPanel ai={ai} settings paused={false} text={text} />}
                <section className={panel + " space-y-4"}>
                    {languageControls}
                    {display}
                    <div className="b-sample" lang="ja" style={{ fontSize: preferences.fontSize }}>
                        {preferences.showRuby ? <><ruby>駅<rt>えき</rt></ruby>の<ruby>東口<rt>ひがしぐち</rt></ruby>で</> : "駅の東口で"}会いましょう。
                    </div>
                </section>
                <a href={`/${locale}${SCREEN_PATH}`} className={primary + " self-start"}>{text("enter")}</a>
            </> : <>
                {quick && !guided && !active && (
                    <section className={panel + " flex flex-wrap items-center justify-between gap-3"}>
                        <div><h2 className="font-bold">{library.model.name} · {preferences.device.toUpperCase()}</h2>
                            <p className={muted}>{text("returnHint")}</p></div>
                        <button className={primary} disabled={capture.choosing || library.progress !== null}
                            onClick={() => { void capture.start(); void library.run("open"); }}>
                            <Play size={16} />{text("restart")}
                        </button>
                    </section>
                )}
                {!active && guided && (
                    <ol className="b-steps">
                        <li>01 · {nav("configure")}</li>
                        <li>02 · {nav("screen")}</li>
                        <li>03 · {nav("area")}</li>
                    </ol>
                )}
                {active || (!guided && quick) ? (
                    <details>
                        <summary className="cursor-pointer text-sm font-bold">
                            {execution?.name ?? nav("configure")} · {text("change")}
                            {library.progress !== null && ` · ${library.progress}%`}
                        </summary>
                        <div className="mt-3">{controls}</div>
                    </details>
                ) : controls}

                <section className={panel + " space-y-4"}>
                    {!active && <div>
                        <h2 className="font-bold">02 · {text("step2")}</h2>
                        <p className={muted}>{text("startHint")}</p>
                    </div>}
                    <div className="flex flex-wrap items-center gap-2">
                        {active ? <>
                            <button className={button} onClick={capture.stop}>
                                <Square size={14} />{text(capture.type === "image" ? "clear" : "close")}
                            </button>
                            {capture.type === "stream" && <button className={button} onClick={capture.togglePause}>
                                {capture.paused ? <Play size={16} /> : <Pause size={16} />}
                                {text(capture.paused ? "resume" : "pause")}
                            </button>}
                            <button className={primary} onClick={() => setFrame(capture.source.current)}>
                                <Crop size={16} />{text("step3")}
                            </button>
                            {capture.area && <button className={button} onClick={() => capture.crop(null)}>{text("remove")}</button>}
                        </> : <>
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
                        </>}
                    </div>
                    {languageControls}
                    {display}
                    <p role="status" className={failed ? "text-sm text-rose-600 dark:text-rose-300" : muted}>
                        {execution && execution.name + " · "}{text(status.status)}
                        {status.layers && ` · ${status.layers}`}
                        {status.ms !== undefined && ` · ${status.ms} ms`}
                    </p>
                    {capture.error && <p role="alert" className="text-sm text-rose-600 dark:text-rose-300">{text(capture.error)}</p>}
                </section>
                {allowServer && <AdminModelPanel current={current} scope={scope} login={login} description={description}
                    blocked={capture.paused || !!frame || library.progress !== null || status.status === "loading"}
                    change={setServer} text={text} />}
                {areaAiAvailable && capture.area && <AreaAiPanel ai={ai} settings={false} paused={capture.paused} text={text} />}
                {!active ? <section className={panel}>
                    <h2 className="font-bold">03 · {text("step3")}</h2>
                    <p className={muted}>{text("cropHint")}</p>
                </section> : capture.phrases.length ? (
                    <ReadingBoard phrases={capture.phrases} answers={queue.answers} areaAnswers={ai.enabled ? ai.answers : undefined}
                        target={target} preferences={preferences} text={text} />
                ) : <p role="status" className={panel + " py-14 text-center"}>{text(capture.paused ? "paused" : capture.waiting ? "reading" : "empty")}</p>}
                {frame && active && (
                    <CropDialog frame={frame} selection={capture.area} text={text} onClose={() => setFrame(null)}
                        onSelect={box => { setFrame(null); capture.crop(box); }} />
                )}
            </>}
            <footer className={muted + " flex flex-wrap justify-between gap-3"}>
                {text(adminCpuAvailable && admin ? "serverPrivacy" : areaAiAvailable ? "privacy" : "localPrivacy")}
                <a className={link} target="_blank" rel="noreferrer" href={`${WORKER_PATH}/licenses/components.txt`}>
                    {text("notices")}
                </a>
            </footer>
        </div>
    );
}
