"use client";

import { useEffect, useRef, useState, type ReactNode, type PointerEvent } from "react";
import { useSession } from "next-auth/react";
import { novelReaderBasePath } from "@/features/novel/readerModel";
import { phrase, point, type PickedText } from "@/features/novel/expression";
import { ExpressionCard, labels } from "./NovelExpressionCard";
import type { NovelReaderController } from "@/hooks/novel/useNovelReaderController";
import type { ReaderSnapshot } from "@/types/novel/reader";

type Props = { controller: NovelReaderController; snapshot: ReaderSnapshot; listening?: boolean; children: ReactNode };
type Press = { root: HTMLElement; id: number; x: number; y: number; time: number; moved: boolean };
/** 본문 한 곳에서만 제스처를 판정한다. 낭독 중 짧은 탭과 키보드 이동은 기존 문장으로 전달한다. */
export default function NovelExpressionReader({ controller, snapshot, listening, children }: Props) {
    const { platform, novel, episode, targetLanguage, audio } = controller;
    const sessionId = useSession().data?.loginSessionId;
    const [pick, setPick] = useState<PickedText>();
    const [selection, setSelection] = useState<PickedText>();
    const area = useRef<HTMLDivElement>(null);
    const press = useRef<Press | null>(null);
    const suppress = useRef(false);
    const resume = useRef(false);
    const segments = snapshot.segments;

    // 단어장에서 돌아온 경우 최초 표시 때만 예문 위치로 복귀한다.
    const arrived = useRef(false);
    useEffect(() => {
        if (listening || arrived.current || !segments.length) return;
        arrived.current = true;
        const match = /^#source-(\d+)$/.exec(location.hash);
        if (match) area.current?.querySelectorAll("[data-segment-id]")[Number(match[1])]
            ?.scrollIntoView({ block: "center" });
    }, [listening, segments]);

    // 터치 선택 핸들 및 키보드 선택은 범위 조정이 끝난 뒤 명시적으로 조회할 수 있게 한다.
    useEffect(() => {
        function changed() {
            const node = window.getSelection()?.anchorNode;
            const root = (node instanceof Element ? node : node?.parentElement)?.closest<HTMLElement>("[data-novel-source]");
            const segment = root && area.current?.contains(root)
                ? segments.find(item => item.id === root.dataset.novelSource) : undefined;
            setSelection(root && segment ? phrase(root, segment) ?? undefined : undefined);
        }
        document.addEventListener("selectionchange", changed);
        return () => document.removeEventListener("selectionchange", changed);
    }, [segments]);

    // 현재 재생 중인 경우에만 직접 멈추고, 사용자가 미리 멈춘 낭독은 재개하지 않는다.
    function open(next: PickedText) {
        if (pick || !sessionId) return;
        resume.current = ["playing", "loading", "waiting"].includes(audio.status);
        if (resume.current) audio.pause();
        window.getSelection()?.removeAllRanges();
        setSelection(undefined);
        setPick(next);
    }

    // 조회하기 직전까지 재생 중이던 회차만 같은 위치에서 재개한다.
    function close() {
        setPick(undefined);
        if (resume.current && audio.status === "paused") audio.resume();
        resume.current = false;
    }

    // 기본 스크롤을 가로채지 않는다. 손가락이 움직인 경우에는 단어 탭으로 해석하지 않는다.
    function down(event: PointerEvent<HTMLDivElement>) {
        press.current = null;
        suppress.current = false;
        const root = (event.target as HTMLElement).closest<HTMLElement>("[data-novel-source]");
        if (!root || !event.isPrimary || event.button !== 0 || !sessionId) return;
        press.current = { root, id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp, moved: false };
    }

    // 드래그 종료와 뒤따르는 click을 분리해 한 동작이 문장 이동까지 일으키지 않게 한다.
    function up(event: PointerEvent<HTMLDivElement>) {
        const start = press.current;
        press.current = null;
        if (!start || event.pointerId !== start.id) return;
        const segment = segments.find(item => item.id === start.root.dataset.novelSource);
        if (!segment) return;
        const selected = phrase(start.root, segment);
        const held = event.timeStamp - start.time >= 450;
        if (selected && (event.pointerType === "mouse" || start.moved)) {
            suppress.current = true;
            open(selected);
            return;
        }
        if (start.moved || window.getSelection()?.isCollapsed === false && !held) {
            suppress.current = true;
            return;
        }
        if (listening && !held) return;
        const hit = point(start.root, segment, start.x, start.y);
        if (hit) {
            suppress.current = true;
            open(hit);
        }
    }

    // 모바일 브라우저가 길게 누르기를 메뉴로 바꿔 pointerup을 취소해도 낭독 위치를 옮기지 않는다.
    function touchMenu(event: React.MouseEvent<HTMLDivElement>) {
        const start = press.current;
        if (!listening || !start || start.moved || event.timeStamp - start.time < 350
            || window.getSelection()?.isCollapsed === false) return;
        const segment = segments.find(item => item.id === start.root.dataset.novelSource);
        const hit = segment && point(start.root, segment, start.x, start.y);
        if (!hit) return;
        event.preventDefault();
        suppress.current = true;
        press.current = null;
        open(hit);
    }

    const index = pick ? segments.findIndex(segment => segment.id === pick.segment.id) : -1;
    const label = [platform.toLowerCase(), novel, episode || "0", index].join("/");
    return <>
        <div ref={area} className="contents" onPointerDownCapture={down} onPointerUpCapture={up}
            onTouchStart={event => {
                if ((event.target as Element).closest("[data-novel-source]")) event.stopPropagation();
            }}
            onTouchEnd={event => {
                if ((event.target as Element).closest("[data-novel-source]")) event.stopPropagation();
            }}
            onPointerMoveCapture={event => {
                const start = press.current;
                if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 7) start.moved = true;
            }}
            onContextMenu={touchMenu}
            onPointerCancelCapture={() => { press.current = null; }}
            onClickCapture={event => {
                if (!suppress.current || !event.detail) return;
                suppress.current = false;
                event.preventDefault();
                event.stopPropagation();
            }}>
            {children}
        </div>
        {selection && !pick && sessionId && <button type="button"
            className="fixed bottom-44 left-1/2 z-50 -translate-x-1/2 rounded-full bg-indigo-600 px-5 py-3 text-white shadow-lg"
            onPointerDown={event => event.preventDefault()} onClick={() => open(selection)}>{labels[targetLanguage][0]}</button>}
        {pick && sessionId && <ExpressionCard key={`${sessionId}:${snapshot.revision}:${targetLanguage}`} pick={pick} close={close}
            label={label} base={novelReaderBasePath(platform, novel, episode)} revision={snapshot.revision}
            language={targetLanguage} sessionId={sessionId} />}
    </>;
}
