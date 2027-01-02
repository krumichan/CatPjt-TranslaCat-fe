import { useRef, type ReactNode } from "react";
import { Choice } from "@/components/common/Choice";
import { ServiceArt } from "@/components/service-select/ServiceArt";
import { useTranslations } from "next-intl";
import {
    BookOpen, ChevronDown, Download, FolderOpen, HardDrive, Languages,
    ListOrdered, MessageSquareText, MonitorPlay, Trash2, Zap,
} from "lucide-react";

import type { Text } from "./messages";
import { models, officialUrl } from "./storage";
import { button, link, muted, panel, primary } from "./styles";
import type { useLibrary } from "./useLibrary";

type Props = {
    library: ReturnType<typeof useLibrary>;
    settings: boolean;
    loaded: boolean;
    release: () => void;
    text: Text;
};

// 작은 저장 조각은 MB로, 모델 전체는 배포 안내와 같은 십진 GB로 표시한다.
function sizeLabel(bytes: number) {
    return bytes >= 1e9 ? (bytes / 1e9).toFixed(2) + " GB" : Math.ceil(bytes / 1e6) + " MB";
}

/** 모델은 사용자가 선택한 시점에만 읽는다. 설정에서는 저장과 삭제만 수행한다. */
export function ModelPanel({ library, settings, loaded, release, text }: Props) {
    const nav = useTranslations("Navigation.panel");
    const picker = useRef<HTMLInputElement>(null);
    const { model, change, saved, preferences, progress, isolated, initialized } = library;
    const busy = progress !== null;
    const locked = busy || !initialized;
    const available = saved.includes(model.id);
    const current = library.items[model.id]?.current ?? 0;
    const previous = library.items[model.id]?.previous ?? 0;
    const action = available ? "use" : current ? "continueDownload" : previous ? "update" : "install";
    const remaining = Math.max(0, model.bytes - current);
    const short = library.free !== undefined && library.free < remaining;
    const canUse = !locked && (settings || isolated);
    const official = `https://huggingface.co/${model.repo}/tree/${model.revision}`;

    return (
        <section className={panel + " b-models"}>
            <div className="b-model-title mb-4 flex flex-wrap items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 font-bold">
                    {settings ? text("choose") : text("step1")}
                </h2>
                <div className="flex items-center gap-2 text-sm" role="group" aria-label={text("device")}>
                    <span className={muted}>{text("device")}</span>
                    {(["gpu", "cpu"] as const).map(device => (
                        <button key={device} disabled={locked} aria-pressed={preferences.device === device}
                            className={preferences.device === device ? primary : button}
                            onClick={() => { if (device !== preferences.device) change({ device }); }}>
                            {device === "gpu" ? "WebGPU" : "CPU"}
                        </button>
                    ))}
                </div>
            </div>
            <div className="b-model-list">
                {models.map(item => (
                    <button key={item.id} aria-pressed={item.id === model.id} disabled={locked}
                        className="b-model-choice"
                        onClick={() => { if (item.id !== model.id) change({ model: item.id }); }}>
                        <span className="b-model-name">
                            <ServiceArt
                                name={item.id === "basic" ? "t-market" : item.id === "game" ? "tm-speak" : "tc-book"}
                                className="b-model-art"
                            />
                            <span className="b-model-copy">
                                <strong>{nav(item.id === "basic" ? "standard" : item.id === "game" ? "game" : "quality")}</strong>
                                <span>{item.name}</span>
                            </span>
                            <span className="b-radio" aria-hidden />
                        </span>
                        <span className="b-model-size">
                            <HardDrive size={14} aria-hidden />
                            {item.size.toFixed(2)} GB
                            <span>· {item.id === "game" ? "Q5_K_M" : "Q4_K_M"}</span>
                            {saved.includes(item.id) && " · " + text("done")}
                            {!!library.items[item.id]?.current && !saved.includes(item.id) && " · " + text("partial")}
                        </span>
                        <span className="b-model-hint">{nav(item.id === "basic" ? "standardHint" : item.id === "game" ? "gameHint" : "qualityHint")}</span>
                    </button>
                ))}
            </div>
            {initialized && <div className={muted + " mt-3 flex flex-wrap gap-x-4 gap-y-1"}>
                <span title={model.sha256}>SHA-256 · {model.sha256.slice(0, 10)}</span>
                {library.free !== undefined && <span>{text("free")} {sizeLabel(library.free)}</span>}
                {!busy && !available && <>
                    {current > 0 && <span>{text("partial")} {sizeLabel(current)}</span>}
                    <span className={short ? "text-amber-700 dark:text-amber-300" : ""}>
                        {text("remaining")} {sizeLabel(remaining)}
                    </span>
                </>}
                {busy && library.downloading && <span>{text("checkpoint")}</span>}
            </div>}
            <div className="b-model-actions mt-4 flex flex-wrap items-center gap-2">
                {busy && library.removing ? <span role="status" className={muted}>{text("removing")}</span> : busy ? (
                    <>
                        <span role="status" className={muted}>
                            {text(library.transfer?.checking ? "verify" : "pending")} {progress}%
                            {library.downloading && " · " + sizeLabel(library.transfer?.bytes ?? 0) + " / " + sizeLabel(model.bytes)}
                        </span>
                        <progress aria-label={model.name} className="max-w-44 flex-1 accent-teal-600" max={100} value={progress} />
                        <button className={button} onClick={library.cancel}>{text(library.downloading ? "pauseDownload" : "cancel")}</button>
                    </>
                ) : (
                    <>
                        {loaded ? <button className={button} onClick={release}>{text("unload")}</button>
                            : (!settings || !available) && (
                                <button disabled={!canUse} className={primary}
                                    onClick={() => void library.run(available ? "open" : "download")}>
                                    {!available && <Download size={16} />}{text(!settings && action === "install" ? "getAndUse" : !settings && action === "use" ? "startSaved" : action)}
                                </button>
                            )}
                        {!settings && <>
                            <input type="file" ref={picker} hidden accept=".gguf" onChange={event => {
                                const file = event.target.files?.[0];
                                event.target.value = "";
                                if (file) void library.run("local", file);
                            }} />
                            <button disabled={!canUse} className={button} onClick={() => picker.current?.click()}>
                                <FolderOpen size={16} />{text("localFile")}
                            </button>
                        </>}
                        {available && (settings || library.error === "invalid") && (
                            <button disabled={!canUse} className={button} onClick={() => void library.run("download")}>
                                {text("repair")}
                            </button>
                        )}
                        {previous > 0 && <button className={button} onClick={() => void library.run("previous")}>
                            <Trash2 size={15} />{text("deleteOld")} · {sizeLabel(previous)}
                        </button>}
                        {current > 0 && <button className={button} onClick={() => void library.run("remove")}>
                            <Trash2 size={15} />{text("delete")}
                        </button>}
                    </>
                )}
                <a className={link + " sm:ml-auto"} href={official} target="_blank" rel="noreferrer">{text("terms")}</a>
                <a className={link} target="_blank" rel="noreferrer"
                    href={officialUrl(model)}>
                    {text("source")}
                </a>
            </div>
            <p className={muted + " mt-3"}>{text("modelHint")}</p>
            {!settings && isolated === false && <p role="alert" className="mt-2 text-sm text-amber-700 dark:text-amber-300">{text("isolated")}</p>}
            {library.error && <p role="alert" className="mt-2 text-sm text-rose-600 dark:text-rose-300">{text(library.error)}</p>}
        </section>
    );
}

interface ScreenPreferencesProps {
    library: Props["library"];
    text: Text;
    guided: boolean;
    onGuidedChange: (value: boolean) => void;
    languageControls: ReactNode;
    display: ReactNode;
    children: ReactNode;
}

/** 시작 링크와 읽기 예시를 구성한다. 언어, 모델, 글자 크기는 기존 계정 설정을 그대로 사용한다. */
export function ScreenPreferences({
    library, text, guided, onGuidedChange, languageControls, display, children,
}: ScreenPreferencesProps) {
    const nav = useTranslations("Navigation.panel");
    const { preferences, model, initialized, saved, progress } = library;
    const ready = saved.includes(model.id);
    const busy = progress !== null;
    const sampleKorean = preferences.sourceLanguage === "ko" ||
        (preferences.sourceLanguage === "auto" && preferences.targetLanguage === "ja");

    // 예시는 기기에서만 표시한다. 모델을 로드하거나 읽기·번역 요청을 보내지 않는다.
    const japanese = (
        <span lang="ja">
            {preferences.showRuby ? (
                <><ruby>駅<rt>えき</rt></ruby>の<ruby>東口<rt>ひがしぐち</rt></ruby>で<ruby>会<rt>あ</rt></ruby>いましょう。</>
            ) : "駅の東口で会いましょう。"}
        </span>
    );
    const korean = <span lang="ko">역 동쪽 출구에서 만나요.</span>;

    return (
        <div className="b-screen-preferences">
            <section className={panel + " b-preference-entry"}>
                <h2><MonitorPlay size={18} aria-hidden />{text("openMode")}</h2>
                <div className="b-entry-modes" role="group" aria-label={text("openMode")}>
                    {([false, true] as const).map(steps => (
                        <button
                            key={String(steps)}
                            type="button"
                            aria-pressed={guided === steps}
                            onClick={() => onGuidedChange(steps)}
                        >
                            <strong>
                                {steps ? <ListOrdered size={17} aria-hidden /> : <Zap size={17} aria-hidden />}
                                {nav(steps ? "steps" : "quick")}
                            </strong>
                            <span>{text(steps ? "guidedHelp" : "quickHelp")}</span>
                        </button>
                    ))}
                </div>
            </section>

            <section className={panel + " b-preference-language"}>
                <h2><Languages size={18} aria-hidden />{text("languageModel")}</h2>
                {languageControls}
                <label className="b-preference-model">
                    <span>
                        {text("choose")}
                        <small>{model.name} · {text(ready ? "done" : "install")}</small>
                    </span>
                    <Choice
                        className={button}
                        aria-label={text("choose")}
                        value={model.id}
                        disabled={!initialized || busy}
                        onChange={event => {
                            const selected = models.find(item => item.id === event.target.value);
                            if (selected && selected.id !== model.id) library.change({ model: selected.id });
                        }}
                    >
                        {models.map(item => (
                            <option key={item.id} value={item.id}>
                                {nav(item.id === "basic" ? "standard" : item.id === "game" ? "game" : "quality")}
                            </option>
                        ))}
                    </Choice>
                </label>
            </section>

            <section className={panel + " b-preference-reading"}>
                <h2><BookOpen size={18} aria-hidden />{text("viewTitle")}</h2>
                <div className="b-reading-example">
                    <div>
                        <MessageSquareText size={15} aria-hidden />
                        {text("sampleTitle")}
                        <span>{text(sampleKorean ? "ko" : "ja")} → {text(sampleKorean ? "ja" : "ko")}</span>
                    </div>
                    <p style={{ fontSize: preferences.fontSize }}>{sampleKorean ? korean : japanese}</p>
                    <p>{sampleKorean ? japanese : korean}</p>
                </div>
                {display}
            </section>

            {/* 다운로드, 기기 선택, 파일 검증 및 삭제는 기존 패널 한 곳에서만 실행한다. */}
            <details className="b-preference-downloads">
                <summary>
                    <HardDrive size={16} aria-hidden />{text("downloads")}
                    <span>{busy ? progress + "%" : preferences.device === "gpu" ? "WebGPU" : "CPU"}</span>
                    <ChevronDown size={16} aria-hidden />
                </summary>
                {children}
            </details>
        </div>
    );
}
