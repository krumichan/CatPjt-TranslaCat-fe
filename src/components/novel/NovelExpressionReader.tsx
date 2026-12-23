"use client";

import { useEffect, useRef, useState, type ReactNode, type PointerEvent } from "react";
import { useSession } from "next-auth/react";
import { BookmarkPlus, Check, Volume2, X } from "lucide-react";
import { apiClient } from "@/lib/apiClient";
import { novelReaderBasePath } from "@/features/novel/readerModel";
import { draft, phrase, point, verified, type Explanation, type PickedText } from "@/features/novel/expression";
import { newCameraRequestId, saveWordbookEntry } from "@/services/camera-translation/cameraTranslationService";
import type { NovelReaderController } from "@/hooks/novel/useNovelReaderController";
import type { ReaderSnapshot } from "@/types/novel/reader";

type Props = { controller: NovelReaderController; snapshot: ReaderSnapshot; listening?: boolean; children: ReactNode };
type Press = { root: HTMLElement; id: number; x: number; y: number; time: number; moved: boolean };
const labels = {
    ko: ["표현 찾기", "뜻을 확인하고 있어요", "설명을 불러오지 못했습니다.", "다시 시도", "단어장 등록", "저장됨",
        "저장하지 못했습니다. 다시 시도해 주세요.", "닫기", "발음 듣기", "200자 이내로 선택해 주세요.", "일본어 음성을 사용할 수 없습니다."],
    en: ["Look up", "Looking up this expression…", "Could not load the explanation.", "Retry", "Save to wordbook",
        "Saved", "Could not save. Try again.", "Close", "Listen", "Select up to 200 characters.", "Japanese voice unavailable."]
};

/** 선택한 한 표현의 수명 동안만 요청과 발음 재생을 소유한다. 저장 재시도는 같은 키를 사용한다. */
function ExpressionCard({ pick, base, revision, language, label, sessionId, close }: {
    pick: PickedText; base: string; revision: string; language: "ko" | "en"; label: string;
    sessionId: string; close: () => void;
}) {
    const copy = labels[language];
    const dialog = useRef<HTMLDialogElement>(null);
    const backdropPress = useRef(false);
    const [entry, setEntry] = useState<Explanation>();
    const [attempt, setAttempt] = useState(0);
    const [failed, setFailed] = useState(false);
    const [save, setSave] = useState<"ready" | "busy" | "saved" | "error">("ready");
    const [speechError, setSpeechError] = useState(false);
    const request = useRef<AbortController | null>(null);
    const speech = useRef<SpeechSynthesisUtterance | null>(null);
    const [key] = useState(newCameraRequestId);
    const tooLong = pick.end !== undefined && Array.from(pick.segment.plainJa.slice(pick.start, pick.end)).length > 200;

    useEffect(() => {
        const element = dialog.current;
        element?.showModal();
        return () => {
            request.current?.abort();
            if (speech.current) window.speechSynthesis.cancel();
            element?.close();
        };
    }, []);

    useEffect(() => {
        if (tooLong) return;
        const controller = new AbortController();
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(25_000)]);
        // 본문과 사용자 ID를 보내지 않고 서버가 인증한 회차와 좌표만 전달한다.
        void apiClient(base + "/expression", {
            method: "POST", signal, cache: "no-store",
            body: JSON.stringify({ revision, segmentId: pick.segment.id, start: pick.start, end: pick.end, targetLanguage: language })
        }, sessionId).then(async response => {
            if (!response.ok) throw new Error("LOOKUP_FAILED");
            const data = await response.json();
            if (!controller.signal.aborted) setEntry(verified(data.body, pick));
        }).catch(() => {
            if (!controller.signal.aborted) setFailed(true);
        });
        return () => controller.abort();
    }, [attempt, base, language, pick, revision, sessionId, tooLong]);

    // 브라우저의 일본어 음성만 이용하고 회차 합성·탐색 큐에는 넣지 않는다.
    function pronounce(item: Explanation) {
        if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return setSpeechError(true);
        if (speech.current) window.speechSynthesis.cancel();
        const voice = new SpeechSynthesisUtterance(item.reading || item.surface);
        voice.lang = "ja-JP";
        speech.current = voice;
        voice.onend = () => { if (speech.current === voice) speech.current = null; };
        voice.onerror = () => { if (speech.current === voice) setSpeechError(true); };
        window.speechSynthesis.speak(voice);
    }

    // 계정 전환과 닫기 이후 늦은 저장 결과를 무시한다.
    async function register(item: Explanation) {
        if (request.current || save === "saved") return;
        const controller = new AbortController();
        request.current = controller;
        setSave("busy");
        try {
            await saveWordbookEntry(draft(item, pick.segment.plainJa, language, label), "NOVEL", key,
                { sessionId, signal: controller.signal });
            if (!controller.signal.aborted) setSave("saved");
        } catch {
            if (!controller.signal.aborted) setSave("error");
        } finally {
            request.current = null;
        }
    }

    return <dialog ref={dialog} aria-label={copy[0]} lang={language}
        onTouchStart={event => event.stopPropagation()} onTouchEnd={event => event.stopPropagation()}
        onCancel={event => { event.preventDefault(); event.stopPropagation(); close(); }}
        onPointerDown={event => { backdropPress.current = event.target === event.currentTarget; }}
        onPointerCancel={() => { backdropPress.current = false; }}
        onClick={event => {
            // 창을 연 손가락의 합성 click은 배경에서 시작한 클릭이 아니다.
            event.stopPropagation();
            if (backdropPress.current && event.target === event.currentTarget) close();
            backdropPress.current = false;
        }}
        className="fixed inset-x-0 top-auto bottom-0 mx-auto mb-0 max-h-[82dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-t-3xl bg-white text-base text-slate-900 shadow-2xl backdrop:bg-slate-950/50 sm:inset-y-0 sm:my-auto sm:rounded-3xl dark:bg-slate-900 dark:text-slate-100">
        <div className="space-y-4 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] wrap-break-word">
            <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1 font-ja" lang="ja">
                    <h3 className="text-2xl font-bold">{entry?.surface ?? (pick.end === undefined ? copy[0] : pick.segment.plainJa.slice(pick.start, pick.end))}</h3>
                    {entry && <p className="mt-1 text-indigo-600 dark:text-indigo-300">{entry.reading}
                        {entry.surface !== entry.lemma && <span className="ml-3 text-slate-500 dark:text-slate-300">{entry.lemma}</span>}</p>}
                </div>
                {entry && <button type="button" aria-label={copy[8]} className="rounded-full p-3 hover:bg-indigo-500/10"
                    onClick={() => pronounce(entry)}><Volume2 size={20} /></button>}
                <button type="button" aria-label={copy[7]} onClick={close} className="rounded-full p-3 hover:bg-slate-500/10"><X size={20} /></button>
            </div>
            {speechError && <p role="alert">{copy[10]}</p>}
            {tooLong ? <p role="alert">{copy[9]}</p> : failed ? <p role="alert">{copy[2]} <button type="button" className="underline"
                onClick={() => { setFailed(false); setAttempt(value => value + 1); }}>{copy[3]}</button></p> :
                !entry ? <p role="status">{copy[1]}</p> : <>
                    <div><p className="text-xl font-semibold">{entry.meaning}</p><p className="mt-2">{entry.grammar}</p></div>
                    <div className="space-y-1 rounded-2xl bg-indigo-50 p-4 dark:bg-indigo-400/10">
                        <p lang="ja" className="font-ja">{entry.example}</p>
                        <p className="text-sm text-slate-600 dark:text-slate-300">{entry.translation}</p>
                    </div>
                    {save === "error" && <p role="alert">{copy[6]}</p>}
                    <button type="button" className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 font-semibold text-white disabled:bg-slate-600"
                        disabled={save === "busy" || save === "saved"} onClick={() => void register(entry)}>
                        {save === "saved" ? <><Check size={18} />{copy[5]}</> : <><BookmarkPlus size={18} />{copy[4]}</>}
                    </button>
                </>}
        </div>
    </dialog>;
}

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
