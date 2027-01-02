import { useRef } from "react";
import { Check, Download, FolderOpen, HardDrive, Trash2 } from "lucide-react";

import type { Text } from "./messages";
import { models, modelUrl } from "./storage";
import { button, link, muted, panel, primary } from "./styles";
import type { useLibrary } from "./useLibrary";

type Props = {
    library: ReturnType<typeof useLibrary>;
    settings: boolean;
    loaded: boolean;
    release: () => void;
    text: Text;
};

/** 모델은 사용자가 선택한 시점에만 읽는다. 설정에서는 저장과 삭제만 수행한다. */
export function ModelPanel({ library, settings, loaded, release, text }: Props) {
    const picker = useRef<HTMLInputElement>(null);
    const { model, change, saved, preferences, progress, isolated, initialized } = library;
    const busy = progress !== null;
    const locked = busy || !initialized;
    const available = saved.includes(model.id);
    const canUse = !locked && (settings || isolated);
    const official = `https://huggingface.co/${model.repo}`;

    return (
        <section className={panel}>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 font-bold">
                    <HardDrive size={18} />{settings ? text("choose") : "01 · " + text("step1")}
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
            <div className="grid gap-3 sm:grid-cols-3">
                {models.map(item => (
                    <button key={item.id} aria-pressed={item.id === model.id} disabled={locked}
                        className="rounded-xl border border-slate-200 p-4 text-left transition hover:border-teal-500 aria-pressed:border-teal-600 aria-pressed:bg-teal-50 dark:border-slate-700 dark:aria-pressed:border-teal-400 dark:aria-pressed:bg-teal-950"
                        onClick={() => { if (item.id !== model.id) change({ model: item.id }); }}>
                        <span className="flex items-center justify-between font-bold">
                            {item.name}{item.id === model.id && <Check className="text-teal-600 dark:text-teal-300" size={18} />}
                        </span>
                        <span className={muted}>
                            {item.size.toFixed(2)} GB · {item.id === "game" ? "Q5_K_M" : "Q4_K_M"}
                            {saved.includes(item.id) && " · " + text("done")}
                        </span>
                    </button>
                ))}
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
                {busy ? (
                    <>
                        <span role="status" className={muted}>{text(library.checking ? "verify" : "pending")} {progress}%</span>
                        <progress className="max-w-44 flex-1 accent-teal-600" max={100} value={progress} />
                        <button className={button} onClick={library.cancel}>{text("cancel")}</button>
                    </>
                ) : (
                    <>
                        {loaded ? <button className={button} onClick={release}>{text("unload")}</button>
                            : (!settings || !available) && (
                                <button disabled={!canUse} className={primary}
                                    onClick={() => void library.run(available ? "open" : "download")}>
                                    {!available && <Download size={16} />}{text(available ? "use" : "install")}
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
                        {available && <button className={button} onClick={() => void library.run("remove")}>
                            <Trash2 size={15} />{text("delete")}
                        </button>}
                    </>
                )}
                <a className={link + " sm:ml-auto"} href={official} target="_blank" rel="noreferrer">{text("terms")}</a>
                <a className={link} target="_blank" rel="noreferrer"
                    href={modelUrl(model).startsWith(official + "/") ? modelUrl(model) : official + "/resolve/main/" + model.file}>
                    {text("source")}
                </a>
            </div>
            <p className={muted + " mt-3"}>{text("modelHint")}</p>
            {!settings && isolated === false && <p role="alert" className="mt-2 text-sm text-amber-700 dark:text-amber-300">{text("isolated")}</p>}
            {library.error && <p role="alert" className="mt-2 text-sm text-rose-600 dark:text-rose-300">{text(library.error)}</p>}
        </section>
    );
}
