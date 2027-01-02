import { useEffect, useRef, useState, type PointerEvent } from "react";

import { regionFrom } from "./engine";
import type { Text } from "./messages";
import type { Region } from "./model";
import { dimensions, type Source } from "./reader";
import { button, primary } from "./styles";

interface Props {
    frame: Source;
    selection: Region | null;
    text: Text;
    onClose: () => void;
    onSelect: (box: Region) => void;
}

type Point = [number, number];
type Drag = {
    id: number;
    mode: string;
    start: Point;
    before: Region | null;
};

const handles = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

// 원본이 축소돼도 테두리의 조작 폭은 화면 픽셀을 기준으로 삼는다.
function hit(box: Region | null, [x, y]: Point, dx: number, dy: number) {
    if (!box || x < box.x - dx || x > box.x + box.w + dx || y < box.y - dy || y > box.y + box.h + dy) {
        return "draw";
    }

    const horizontal = Math.min(dx, box.w / 3);
    const vertical = Math.min(dy, box.h / 3);
    const side = x <= box.x + horizontal ? "w" : x >= box.x + box.w - horizontal ? "e" : "";
    const edge = y <= box.y + vertical ? "n" : y >= box.y + box.h - vertical ? "s" : "";
    return edge + side || "move";
}

// 포인터가 캔버스를 벗어나도 영상 좌표 안에서 이동하거나 반대편을 고정한 채 크기를 바꾼다.
function update({ mode, start, before }: Drag, [x, y]: Point): Region {
    if (!before || mode === "draw") return regionFrom(start, [x, y]);
    if (mode === "move") {
        return {
            ...before,
            x: Math.max(0, Math.min(1 - before.w, before.x + x - start[0])),
            y: Math.max(0, Math.min(1 - before.h, before.y + y - start[1])),
        };
    }

    return regionFrom(
        [mode.includes("w") ? x : before.x, mode.includes("n") ? y : before.y],
        [mode.includes("e") ? x : before.x + before.w, mode.includes("s") ? y : before.y + before.h],
    );
}

/** 현재 프레임 하나만 정지시켜 표시하고 원본 비율 기준의 사각형을 반환한다. */
export function CropDialog({ frame, selection, text, onClose, onSelect }: Props) {
    const dialog = useRef<HTMLDialogElement>(null);
    const canvas = useRef<HTMLCanvasElement>(null);
    const drag = useRef<Drag | null>(null);
    const [box, setBox] = useState(selection);
    const [width, height] = dimensions(frame);
    const valid = box && box.w * width >= 30 && box.h * height >= 16;

    useEffect(() => {
        const image = canvas.current;
        if (!image) return;
        image.width = width;
        image.height = height;
        image.getContext("2d")?.drawImage(frame, 0, 0, width, height);
        dialog.current?.showModal();
        return () => {
            image.width = 1;
            image.height = 1;
        };
    }, [frame, height, width]);

    // 영상의 실제 표시 영역만 기준으로 삼아 여백과 캔버스 좌표가 섞이지 않게 한다.
    function point(event: PointerEvent<HTMLCanvasElement>): Point {
        const bounds = event.currentTarget.getBoundingClientRect();
        return [(event.clientX - bounds.left) / bounds.width, (event.clientY - bounds.top) / bounds.height];
    }

    // 마우스와 터치가 같은 조작 계약을 사용하되 터치의 조절점은 조금 넓게 잡는다.
    function action(event: PointerEvent<HTMLCanvasElement>) {
        const bounds = event.currentTarget.getBoundingClientRect();
        const radius = event.pointerType === "touch" ? 16 : 9;
        return hit(box, point(event), radius / bounds.width, radius / bounds.height);
    }

    // 모바일용 모달 폭과 독립적으로 제목과 버튼을 제외한 남은 공간에 원본 비율로 맞춘다.
    return (
        <dialog ref={dialog} onCancel={onClose} aria-labelledby="crop-title"
            className="fixed inset-0 m-auto overflow-hidden rounded-2xl p-2 open:grid sm:p-3"
            style={{ width: "97dvw", maxWidth: "97dvw", height: "96dvh", maxHeight: "96dvh",
                gridTemplateRows: "auto minmax(0, 1fr) auto", gap: "0.5rem" }}>
            <header className="flex items-center justify-between gap-2 px-1">
                <h2 id="crop-title" className="text-sm font-bold sm:text-base">{text("drag")}</h2>
                <output className="hidden shrink-0 text-sm tabular-nums sm:block">
                    {box && Math.round(box.w * width) + " × " + Math.round(box.h * height) + " px"}
                </output>
            </header>
            <div className="grid min-h-0 min-w-0 place-items-center overflow-hidden bg-slate-950"
                style={{ containerType: "size" }}>
                <div className="relative overflow-hidden" style={{
                    width: `min(100cqw, calc(100cqh * ${width / height}))`, aspectRatio: `${width} / ${height}`,
                }}>
                    <canvas ref={canvas} className="absolute inset-0 block h-full w-full cursor-crosshair touch-none"
                        onPointerDown={event => {
                            if (!event.isPrimary || event.button !== 0 || drag.current) return;
                            drag.current = { id: event.pointerId, mode: action(event), start: point(event), before: box };
                            event.currentTarget.setPointerCapture(event.pointerId);
                        }}
                        onPointerMove={event => {
                            const task = drag.current;
                            if (task?.id === event.pointerId) {
                                setBox(update(task, point(event)));
                            } else if (!task) {
                                const mode = action(event);
                                event.currentTarget.style.cursor = mode === "draw" ? "crosshair"
                                    : mode === "move" ? "move" : mode + "-resize";
                            }
                        }}
                        onPointerUp={event => {
                            const task = drag.current;
                            if (task?.id !== event.pointerId) return;
                            drag.current = null;
                            const next = update(task, point(event));
                            setBox(next.w * width >= 30 && next.h * height >= 16 ? next : task.before);
                        }}
                        onLostPointerCapture={event => {
                            if (drag.current?.id !== event.pointerId) return;
                            setBox(drag.current.before);
                            drag.current = null;
                        }}
                    />
                    {box && <div data-crop-box="" aria-hidden="true"
                        className="pointer-events-none absolute border-2 border-teal-300 shadow-[0_0_0_100vmax_#020617aa]"
                        style={{ left: box.x * 100 + "%", top: box.y * 100 + "%", width: box.w * 100 + "%", height: box.h * 100 + "%" }}>
                        {handles.map(edge => <span key={edge}
                            className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-teal-900 bg-white"
                            style={{ left: edge.includes("w") ? 0 : edge.includes("e") ? "100%" : "50%",
                                top: edge.includes("n") ? 0 : edge.includes("s") ? "100%" : "50%" }} />)}
                    </div>}
                </div>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
                <button className={button + " mr-auto px-2!"} disabled={!box} onClick={() => setBox(null)}>{text("remove")}</button>
                <button className={button + " px-2!"} onClick={onClose}>{text("cancel")}</button>
                <button className={primary + " px-2!"} disabled={!valid} onClick={() => box && onSelect(box)}>{text("save")}</button>
            </div>
        </dialog>
    );
}
