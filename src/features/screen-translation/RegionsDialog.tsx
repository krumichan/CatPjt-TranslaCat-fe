import { useEffect, useRef, useState, type PointerEvent } from "react";

import { handles, hit, update, type Point, type Drag } from "./geometry";
import type { Message, Text } from "./messages";
import { dimensions, type Source } from "./reader";
import { cleanRules, maxAreas, readPresets, routes, writePreset, type Preset, type Route, type Rule } from "./regions";
import { autoLayout, collisions, placements, type Layout } from "./outputLayout";
import { LayoutPicker } from "./ResultBoard";
import { button, muted, primary } from "./styles";

type Props = {
    frame: Source;
    initial: Rule[] | null;
    account: string;
    initialGame: string;
    initialLayout: Layout;
    server: boolean;
    ai: boolean;
    text: Text;
    onClose: () => void;
    onApply: (rules: Rule[], layout: Layout, game: string) => void;
};

const routeNames: Record<Route, Message> = {
    local: "routeLocal", ruby: "routeRuby", off: "routeOff", server: "serverTitle", ai: "aiTitle",
};
const field = "w-full min-w-0 rounded-lg border border-slate-400 bg-transparent px-2 py-2 dark:bg-slate-900";
const label = "grid min-w-0 gap-1 text-sm font-semibold";

// 테두리가 아닌 실제 영상 안의 위치를 0..1 좌표로 반환한다.
function point(event: PointerEvent<HTMLCanvasElement>): Point {
    const bounds = event.currentTarget.getBoundingClientRect();
    return [(event.clientX - bounds.left) / bounds.width, (event.clientY - bounds.top) / bounds.height];
}

/** 편집 중에는 한 장의 정지 화면과 초안만 바꾼다. 적용할 때만 기존 인식 세션을 교체한다. */
export function RegionsDialog({
    frame, initial, initialGame, initialLayout, account, server, ai, text, onClose, onApply,
}: Props) {
    const dialog = useRef<HTMLDialogElement>(null);
    const canvas = useRef<HTMLCanvasElement>(null);
    const drag = useRef<(Drag & { area: Rule; previous: Rule[] }) | null>(null);
    const [width, height] = dimensions(frame);
    const [areas, setAreas] = useState(initial ?? []);
    const [selected, select] = useState(initial?.[0]?.id);
    const [games, setGames] = useState<Preset[]>([]);
    const [game, setGame] = useState(initialGame);
    const [layout, setLayout] = useState(initialLayout);
    const [notice, setNotice] = useState<Message | null>(null);
    const active = areas.find(a => a.id === selected);
    const conflict = collisions(placements(areas, layout.boxes)).length > 0;
    const valid = !conflict && areas.every(a => a.w * width >= 30 && a.h * height >= 16) && cleanRules(areas);
    const saved = games.find(p => p.game === game.trim());

    useEffect(() => {
        const image = canvas.current;
        if (!image) return;
        image.width = width;
        image.height = height;
        image.getContext("2d")?.drawImage(frame, 0, 0);
        dialog.current?.showModal();
        return () => {
            image.width = 1;
            image.height = 1;
        };
    }, [frame, width, height]);

    useEffect(() => {
        try {
            setGames(readPresets(localStorage, account));
        } catch {
            setNotice("badGame");
        }
    }, [account]);

    // 직접 저장하거나 삭제할 때에만 브라우저 저장소를 수정한다.
    function persist(remove: boolean) {
        if (!game.trim() || (!remove && !valid)) return;
        if (saved && !window.confirm(text(remove ? "removeGame" : "replaceGame"))) return;
        try {
            setGames(writePreset(localStorage, account, game, remove ? undefined : areas, layout));
            setGame(remove ? "" : game.trim());
            setNotice(remove ? null : "savedGame");
        } catch {
            setNotice("badGame");
        }
    }

    // 캡처한 포인터 하나만 추적한다. 영역을 선택하는 클릭으로 기존 사각형을 지우지 않는다.
    function begin(event: PointerEvent<HTMLCanvasElement>) {
        if (event.button !== 0 || drag.current) return;
        setNotice(null);
        const start = point(event);
        const bounds = event.currentTarget.getBoundingClientRect();
        const radius = event.pointerType === "touch" ? 14 : 7;
        const dx = radius / bounds.width;
        const dy = radius / bounds.height;
        const found = areas.find(a => hit(a, start, 0, 0) !== "draw") ??
            areas.find(a => hit(a, start, dx, dy) !== "draw");
        if (!found && areas.length >= maxAreas) {
            setNotice("areaLimit");
            return;
        }

        // 새 영역의 기본값은 기기 처리다. 다른 영역의 전송 권한은 복제하지 않는다.
        let id = 1;
        while (areas.some(a => a.id === id)) id++;
        const area: Rule = found ?? {
            id, name: text("areaLabel") + " " + id, x: start[0], y: start[1], w: 0, h: 0,
            mode: "local", priority: "normal", font: 0, original: true,
        };
        const mode = hit(found ?? null, start, dx, dy);
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { id: event.pointerId, mode, start, before: found ?? null, area, previous: areas };
        select(area.id);
    }

    // 1픽셀 미만의 클릭이나 취소는 원상 복구한다. 겹친 영역은 재조정할 수 있게 남긴다.
    function move(event: PointerEvent<HTMLCanvasElement>, finish = false) {
        const task = drag.current;
        if (!task || task.id !== event.pointerId) return;
        const next = { ...task.area, ...update(task, point(event)) };
        if (finish) {
            drag.current = null;
            if (next.w * width < 1 || next.h * height < 1) {
                setAreas(task.previous);
                select(task.previous[0]?.id);
                return;
            }
        }
        setAreas(task.before ? task.previous.map(a => a.id === next.id ? next : a) : [...task.previous, next]);
    }

    // 입력 중에는 공백 이름도 허용하고 적용·저장 직전에 전체 배치를 검사한다.
    function patch(change: Partial<Rule>) {
        setNotice(null);
        if (active && change.mode === "off") forgetPosition(active.id);
        setAreas(areas.map(a => a === active ? { ...a, ...change } : a));
    }

    // 삭제하거나 제외한 영역의 결과 위치를 다음에 같은 번호를 받는 영역이 이어받지 않는다.
    function forgetPosition(id: number) {
        setLayout(old => ({ ...old, boxes: old.boxes.filter(box => box.id !== id) }));
    }

    return (
        <dialog ref={dialog} onCancel={onClose} aria-labelledby="areas-title" data-regions-editor=""
            className="fixed inset-0 m-auto overflow-hidden rounded-2xl p-3 backdrop:bg-black/60"
            style={{ width: "97dvw", maxWidth: "97dvw", height: "96dvh", maxHeight: "96dvh" }}>
            <div className="flex h-full min-w-0 flex-col gap-2">
                <header className="flex items-center justify-between">
                    <h2 className="font-bold" id="areas-title">{text("custom")} · {areas.length} / {maxAreas}</h2>
                    <span className={muted}>{width} × {height}</span>
                </header>
                <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)_minmax(0,1fr)] gap-3 md:grid-cols-[minmax(0,1fr)_19rem] md:grid-rows-1">
                    <div className="grid min-h-0 min-w-0 place-items-center overflow-hidden rounded-lg bg-slate-950"
                        style={{ containerType: "size" }}>
                        <div className="relative" style={{
                            width: `min(100cqw, calc(100cqh * ${width / height}))`, aspectRatio: `${width} / ${height}`,
                        }}>
                            <canvas ref={canvas} data-area-canvas="" aria-label={text("areaHelp")}
                                className="absolute inset-0 size-full touch-none cursor-crosshair select-none"
                                onPointerDown={begin} onPointerMove={event => move(event)} onPointerUp={event => move(event, true)}
                                onLostPointerCapture={event => {
                                    if (drag.current?.id !== event.pointerId) return;
                                    setAreas(drag.current.previous);
                                    drag.current = null;
                                }} />
                            {areas.map(a => (
                                <div key={a.id} data-area-id={a.id} aria-hidden="true"
                                    className={"pointer-events-none absolute border-2 " + (a === active
                                        ? "border-amber-300 bg-amber-300/10" : "border-teal-300 bg-teal-300/10")}
                                    style={{ left: a.x * 100 + "%", top: a.y * 100 + "%", width: a.w * 100 + "%",
                                        height: a.h * 100 + "%", backgroundColor: a.mode === "off" ? "#020617aa" : undefined }}>
                                    <span className="block w-fit max-w-full truncate bg-slate-950/90 px-1 text-xs font-bold text-white">
                                        {a.id} · {a.name} · {text(routeNames[a.mode])}
                                    </span>
                                    {a === active && handles.map(edge => <span key={edge}
                                        className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-slate-900 bg-white"
                                        style={{ left: edge.includes("w") ? 0 : edge.includes("e") ? "100%" : "50%",
                                            top: edge.includes("n") ? 0 : edge.includes("s") ? "100%" : "50%" }} />)}
                                </div>
                            ))}
                        </div>
                    </div>
                    <aside className="min-w-0 space-y-3 overflow-y-auto overscroll-contain px-1">
                        <p className={muted}>{text("areaHelp")}</p>
                        {!!areas.length && <div className="flex flex-wrap gap-1">
                            {areas.map(a => <button key={a.id} className={a === active ? primary : button}
                                title={a.name} aria-label={a.name} aria-pressed={a === active} onClick={() => select(a.id)}>
                                {a.id}
                            </button>)}
                        </div>}
                        {active && <>
                            <label className={label}>{text("areaName")}
                                <input className={field} data-area-name="" value={active.name} maxLength={32}
                                    onChange={e => patch({ name: e.target.value })} />
                            </label>
                            <label className={label}>{text("modeLabel")}
                                <select className={field} data-area-mode="" value={active.mode}
                                    onChange={e => patch({ mode: e.target.value as Route })}>
                                    {routes.map(mode => {
                                        const blocked = (mode === "server" && !server) || (mode === "ai" && !ai);
                                        if (blocked && active.mode !== mode) return null;
                                        return <option key={mode} value={mode} disabled={blocked}>
                                            {text(routeNames[mode])}{blocked && " · " + text("customSaved")}
                                        </option>;
                                    })}
                                </select>
                            </label>
                            {active.mode !== "off" && <>
                                <div className="grid grid-cols-2 gap-2">
                                    <label className={label}>{text("priority")}
                                        <select className={field} value={active.priority} data-area-priority=""
                                            onChange={e => patch({ priority: e.target.value as Rule["priority"] })}>
                                            {(["fast", "normal", "slow"] as const).map(p => <option key={p} value={p}>{text(p)}</option>)}
                                        </select>
                                    </label>
                                    <label className={label}>{text("font")}
                                        <select className={field} data-area-font="" value={active.font}
                                            onChange={e => patch({ font: Number(e.target.value) })}>
                                            <option value={0}>{text("inheritFont")}</option>
                                            {Array.from({ length: 18 }, (_, i) => (i + 7) * 2)
                                                .map(n => <option key={n} value={n}>{n}px</option>)}
                                        </select>
                                    </label>
                                </div>
                                {active.mode !== "ruby" && <label className="flex items-center gap-2 text-sm">
                                    <input data-area-original="" type="checkbox" checked={active.original}
                                        onChange={e => patch({ original: e.target.checked })} />{text("showSource")}
                                </label>}
                            </>}
                            <button data-area-remove="" className={button} onClick={() => {
                                const rest = areas.filter(a => a !== active);
                                forgetPosition(active.id);
                                setAreas(rest);
                                select(rest[0]?.id);
                                setNotice(null);
                            }}>{text("eraseArea")}</button>
                        </>}
                        <fieldset className="min-w-0 space-y-2 border-t pt-2">
                            <legend className="text-sm font-bold">{text("layoutTitle")}</legend>
                            <LayoutPicker text={text} layout={layout} change={setLayout} />
                            <p className={muted}>{text("resultHelp")}</p>
                            <p className={muted}>{text("outputFits")}</p>
                            {!!layout.boxes.length && <button type="button" className={button}
                                onClick={() => setLayout({ ...layout, boxes: [] })}>{text("resetOutputs")}</button>}
                        </fieldset>
                        <fieldset className="min-w-0 space-y-2 border-t pt-2">
                            <legend className="text-sm font-bold">{text("preset")}</legend>
                            <label className={label}>{text("game")}
                                <input className={field} data-game-name="" value={game} maxLength={64}
                                    onChange={e => { setGame(e.target.value); setNotice(null); }} />
                            </label>
                            <button data-game-save="" disabled={!game.trim() || !valid} className={button}
                                onClick={() => persist(false)}>{text("saveGame")}</button>
                            {!!games.length && <>
                                <select className={field} aria-label={text("preset")} value={saved?.game ?? ""} data-game-list=""
                                    onChange={e => { setGame(e.target.value); setNotice(null); }}>
                                    <option value="">{text("preset")}</option>
                                    {games.map(p => <option key={p.game} value={p.game}>{p.game}</option>)}
                                </select>
                                <div className="flex flex-wrap gap-1">
                                    <button className={button} data-game-load="" disabled={!saved} onClick={() => {
                                        if (!saved) return;
                                        setAreas(saved.areas);
                                        setLayout(saved.layout ?? autoLayout);
                                        select(saved.areas[0].id);
                                        setNotice(null);
                                    }}>{text("loadGame")}</button>
                                    <button className={button} data-game-remove="" disabled={!saved}
                                        onClick={() => persist(true)}>{text("eraseGame")}</button>
                                </div>
                            </>}
                            <p className={muted}>{text("presetHint")}</p>
                            {areas.some(a => a.mode === "server" || a.mode === "ai") && <p className={muted}>{text("customHint")}</p>}
                        </fieldset>
                    </aside>
                </div>
                <footer className="flex flex-wrap items-center justify-end gap-2">
                    <output className="mr-auto text-sm">{conflict ? text("sourceConflict") : areas.length > 0 && !valid ? text("badArea") : notice && text(notice)}</output>
                    <button className={button} onClick={onClose}>{text("cancel")}</button>
                    <button data-area-apply="" className={primary} disabled={!valid}
                        onClick={() => valid && onApply(valid, layout, game.trim())}>{text("applyAreas")}</button>
                </footer>
            </div>
        </dialog>
    );
}
