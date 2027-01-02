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

/** 현재 프레임 하나만 정지시켜 표시하고 원본 비율 기준의 사각형을 반환한다. */
export function CropDialog({ frame, selection, text, onClose, onSelect }: Props) {
    const dialog = useRef<HTMLDialogElement>(null);
    const canvas = useRef<HTMLCanvasElement>(null);
    const start = useRef<number[] | null>(null);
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

    // 화면 축소와 터치 드래그가 적용된 실제 경계에서 영상 내 위치를 얻는다.
    function point(e: PointerEvent<HTMLCanvasElement>) {
        const bounds = e.currentTarget.getBoundingClientRect();
        return [(e.clientX - bounds.left) / bounds.width, (e.clientY - bounds.top) / bounds.height];
    }

    return (
        <dialog ref={dialog} onCancel={onClose} aria-labelledby="crop-title"
            className="m-auto max-w-[96vw] rounded-2xl bg-slate-950 p-4 text-white backdrop:bg-black/75">
            <h2 id="crop-title" className="font-bold">{text("drag")}</h2>
            <div className="relative my-4 w-fit overflow-hidden rounded-lg">
                <canvas ref={canvas}
                    className="block max-h-[66dvh] max-w-[88vw] cursor-crosshair touch-none"
                    onPointerDown={event => {
                        start.current = point(event);
                        event.currentTarget.setPointerCapture(event.pointerId);
                    }}
                    onPointerMove={event => {
                        if (start.current) setBox(regionFrom(start.current, point(event)));
                    }}
                    onPointerUp={event => {
                        if (start.current) setBox(regionFrom(start.current, point(event)));
                        start.current = null;
                    }}
                    onPointerCancel={() => { start.current = null; }}
                />
                {box && <div className="pointer-events-none absolute border-2 border-teal-300 shadow-[0_0_0_100vmax_#020617aa]"
                    style={{ left: box.x * 100 + "%", top: box.y * 100 + "%", width: box.w * 100 + "%", height: box.h * 100 + "%" }}
                />}
            </div>
            <div className="flex flex-wrap items-center justify-end gap-3">
                {box && <span className="mr-auto text-sm tabular-nums">{Math.round(box.w * width)} × {Math.round(box.h * height)} px</span>}
                <button className={button} onClick={onClose}>{text("cancel")}</button>
                <button className={primary} disabled={!valid} onClick={() => box && onSelect(box)}>{text("save")}</button>
            </div>
        </dialog>
    );
}
