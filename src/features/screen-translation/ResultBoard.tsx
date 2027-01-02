import {
    useEffect, useRef, useState, type KeyboardEvent, type PointerEvent,
} from "react";
import { Check, RotateCcw, Save, X } from "lucide-react";

import { handles, hit, update, type Drag, type Point } from "./geometry";
import type { Text } from "./messages";
import { changeBox, collisions, inside, nudge, placements, type Layout, type Placement } from "./outputLayout";
import { ReadingBoard, type ReadingProps } from "./ReadingBoard";
import { readPresets, writePreset, type Rule } from "./regions";
import { ResultTile } from "./ResultTile";
import { button, primary } from "./styles";

type Props = {
    rules: Rule[];
    reading: ReadingProps;
    ratio: number;
    layout: Layout;
    editing: boolean;
    account: string;
    game: string;
    onCancel: () => void;
    onApply: (layout: Layout, game: string) => void;
};

const control = button + " min-h-8! px-2! text-sm";
const arrows: Record<string, Point> = {
    ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
};

/** 결과 정렬 방식만 전환한다. 자동 분류와 사용자 정의 인식의 선택과는 별개다. */
export function LayoutPicker({ layout, text, change }: {
    layout: Layout;
    text: Text;
    change: (next: Layout) => void;
}) {
    return (
        <div role="group" aria-label={text("layoutTitle")} className="inline-flex max-w-full items-center gap-0.5 rounded-xl bg-slate-200/70 p-0.5 dark:bg-slate-800">
            {(["auto", "original"] as const).map(mode => (
                <button key={mode} data-layout={mode} type="button" aria-pressed={layout.mode === mode}
                    className={"rounded-lg px-2 py-1.5 text-xs font-bold sm:text-sm " + (layout.mode === mode
                        ? "bg-white text-teal-800 shadow-sm dark:bg-slate-700 dark:text-teal-200"
                        : "text-slate-600 hover:text-teal-800 dark:text-slate-300")}
                    onClick={() => change({ ...layout, mode })}>
                    {text(mode === "auto" ? "flowLayout" : "sourceLayout")}
                </button>
            ))}
        </div>
    );
}

// 공유 화면과 같은 비율의 내부 캔버스만 기준으로 사용한다. 좌우·상하 여백은 제외한다.
function pointer(board: HTMLDivElement, event: PointerEvent): Point {
    const bounds = board.getBoundingClientRect();
    return [(event.clientX - bounds.left) / bounds.width, (event.clientY - bounds.top) / bounds.height];
}

// 매우 좁은 영역도 원문과 번역문을 전체 읽기 보드에서 페이지 단위로 확인할 수 있다.
function Expanded({ rule, reading, close }: { rule: Rule; reading: ReadingProps; close: () => void }) {
    const dialog = useRef<HTMLDialogElement>(null);
    useEffect(() => {
        dialog.current?.showModal();
    }, []);

    const items = reading.phrases.filter(item => item.rule?.id === rule.id);
    return (
        <dialog ref={dialog} data-output-expanded="" onCancel={close} aria-label={rule.name}
            className="m-auto overflow-hidden p-3 backdrop:bg-black/60"
            style={{ width: "96dvw", maxWidth: "96dvw", height: "94dvh", maxHeight: "94dvh" }}>
            <div className="flex h-full min-w-0 flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                    <strong className="truncate">{rule.name}</strong>
                    <button className={control} onClick={close}><X size={16} />{reading.text("doneOptions")}</button>
                </div>
                {items.length ? <ReadingBoard {...reading} phrases={items} rules={[rule]} />
                    : <p role="status">{reading.text("empty")}</p>}
            </div>
        </dialog>
    );
}

/** 결과 좌표는 읽기 규칙과 분리해 초안으로 편집하고 적용할 때만 상위 화면에 반영한다. */
export function ResultBoard({ rules, reading, ratio, layout, editing, account, game, onCancel, onApply }: Props) {
    const { text } = reading;
    const board = useRef<HTMLDivElement>(null);
    const drag = useRef<(Drag & { rule: Rule; previous: Placement[] }) | null>(null);
    const [draft, setDraft] = useState(layout.boxes);
    const [selected, select] = useState(rules.find(a => a.mode !== "off")?.id);
    const [zoom, setZoom] = useState<Rule | null>(null);
    const [title, setTitle] = useState(game);
    const [failed, setFailed] = useState(false);
    const boxes = placements(rules, editing ? draft : layout.boxes);
    const conflicts = collisions(boxes);
    const valid = !conflicts.length && boxes.every(inside);

    // 게임 설정을 명시적으로 저장할 때만 브라우저에 쓴다. 실패하면 초안을 남겨 둔다.
    function finish(save: boolean) {
        if (!valid || drag.current) return;
        const next: Layout = { mode: "original", boxes: draft };
        const name = title.trim();
        if (save) {
            if (!name) return;
            try {
                const existing = readPresets(localStorage, account).some(p => p.game === name);
                if (existing && !window.confirm(text("replaceGame"))) return;
                writePreset(localStorage, account, name, rules, next);
            } catch {
                setFailed(true);
                return;
            }
        }
        onApply(next, name);
    }

    // 내부와 테두리에서 시작하는 이동과 크기 조절을 구분한다. 한 포인터만 사용한다.
    function begin(event: PointerEvent<HTMLButtonElement>, rule: Rule, box: Placement) {
        if (!board.current || drag.current || event.button !== 0) return;
        const bounds = board.current.getBoundingClientRect();
        const radius = event.pointerType === "touch" ? 15 : 8;
        const start = pointer(board.current, event);
        const mode = hit(box, start, radius / bounds.width, radius / bounds.height);
        if (mode === "draw") return;

        event.currentTarget.setPointerCapture(event.pointerId);
        select(rule.id);
        drag.current = { id: event.pointerId, start, before: box, mode, rule, previous: draft };
    }

    // 미세한 포인터 떨림은 클릭으로 처리한다. 캔버스 밖에서 놓더라도 영역 안으로 제한한다.
    function move(event: PointerEvent<HTMLButtonElement>, done = false) {
        const task = drag.current;
        if (!board.current || !task || task.id !== event.pointerId) return;
        const position = pointer(board.current, event);
        if (done) drag.current = null;
        const { clientWidth: width, clientHeight: height } = board.current;
        const distance = Math.hypot((position[0] - task.start[0]) * width, (position[1] - task.start[1]) * height);
        const rect = update(task, position);
        if (distance < 2 || !inside(rect) || (task.mode !== "move" && task.before &&
            (rect.w < Math.min(task.before.w, 36 / width) || rect.h < Math.min(task.before.h, 30 / height)))) {
            if (done) setDraft(task.previous);
            return;
        }
        setDraft(changeBox(task.previous, task.rule, rect));
    }

    // 키보드로도 작은 결과 상자를 선택하고 원본 크기의 1%씩 조정할 수 있다.
    function keyboard(event: KeyboardEvent<HTMLButtonElement>, rule: Rule, box: Placement) {
        const direction = arrows[event.key];
        if (!direction || drag.current) return;
        event.preventDefault();
        const [dx, dy] = direction;
        setDraft(changeBox(draft, rule, nudge(box, dx / 100, dy / 100, event.shiftKey)));
    }

    return (
        <div data-result-board="" className="flex min-h-0 min-w-0 flex-1 flex-col gap-1">
            {editing && (
                <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-1">
                        <button className={control} data-reset-one="" disabled={!draft.some(a => a.id === selected)}
                            onClick={() => setDraft(draft.filter(a => a.id !== selected))}>
                            <RotateCcw size={14} />{text("resetOutput")}
                        </button>
                        <button className={control} data-reset-all="" disabled={!draft.length}
                            onClick={() => setDraft([])}>{text("resetOutputs")}</button>
                        <input data-layout-game="" className="min-w-0 rounded-lg border border-slate-400 bg-transparent px-2 py-1.5 text-sm sm:ml-auto"
                            aria-label={text("game")} placeholder={text("game")} value={title} maxLength={64}
                            onChange={e => { setTitle(e.target.value); setFailed(false); }} />
                        <button className={control} data-save-output="" disabled={!valid || !title.trim()}
                            onClick={() => finish(true)}><Save size={14} />{text("saveOutput")}</button>
                        <button className={control} data-cancel-output="" onClick={onCancel}>{text("cancel")}</button>
                        <button className={primary + " min-h-8! px-2! text-sm"} data-apply-output="" disabled={!valid}
                            onClick={() => finish(false)}><Check size={14} />{text("applyOutput")}</button>
                    </div>
                    <p role="status" className={"text-xs " + (failed || !valid ? "text-rose-600 dark:text-rose-300" : "")}>
                        {failed ? text("badGame") : !valid ? text("outputOverlap") : text("editResultHint")}
                        {!failed && valid && <span className="hidden lg:inline"> {text("arrowHint")}</span>}
                    </p>
                </div>
            )}
            <div className="grid min-h-0 min-w-0 flex-1 place-items-center overflow-hidden rounded-xl bg-slate-200/60 dark:bg-slate-900"
                style={{ containerType: "size" }}>
                <div ref={board} data-result-stage="" className="relative overflow-hidden bg-slate-100 dark:bg-slate-950"
                    style={{ width: `min(100cqw, calc(100cqh * ${ratio}))`, aspectRatio: ratio }}>
                    {boxes.map(box => {
                        const rule = rules.find(a => a.id === box.id)!;
                        const focused = editing && selected === rule.id;
                        const border = conflicts.includes(rule.id) ? "border-rose-500" :
                            focused ? "border-amber-400" : "border-teal-500/60";
                        return (
                            <section key={box.id} data-result-id={box.id} data-zone={box.id} aria-label={rule.name}
                                className={"absolute rounded-lg border-2 " + border + (focused ? " z-10" : "")}
                                style={{ left: box.x * 100 + "%", top: box.y * 100 + "%",
                                    width: box.w * 100 + "%", height: box.h * 100 + "%" }}>
                                <ResultTile rule={rule} reading={reading} editing={editing} expand={() => setZoom(rule)} />
                                {editing && <button type="button" data-output-drag="" aria-pressed={focused}
                                    aria-label={rule.name + " · " + text("editLayout")} title={text("arrowHint")}
                                    className="absolute -inset-0.5 touch-none cursor-move select-none rounded-lg focus-visible:outline-2"
                                    onFocus={() => select(rule.id)}
                                    onPointerDown={e => begin(e, rule, box)} onPointerMove={e => move(e)}
                                    onPointerUp={e => move(e, true)} onKeyDown={e => keyboard(e, rule, box)}
                                    onLostPointerCapture={e => {
                                        if (drag.current?.id !== e.pointerId) return;
                                        setDraft(drag.current.previous);
                                        drag.current = null;
                                    }}>
                                    {handles.map(edge => <span key={edge} aria-hidden="true"
                                        className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-teal-800 bg-white"
                                        style={{ cursor: edge + "-resize", left: edge.includes("w") ? 0 : edge.includes("e") ? "100%" : "50%",
                                            top: edge.includes("n") ? 0 : edge.includes("s") ? "100%" : "50%" }} />)}
                                </button>}
                            </section>
                        );
                    })}
                </div>
            </div>
            {zoom && <Expanded rule={zoom} reading={reading} close={() => setZoom(null)} />}
        </div>
    );
}
