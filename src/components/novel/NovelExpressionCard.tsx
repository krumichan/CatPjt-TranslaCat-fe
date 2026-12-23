"use client";

import { useEffect, useRef, useState } from "react";
import { BookmarkPlus, Check, Volume2, X } from "lucide-react";
import { apiClient } from "@/lib/apiClient";
import { draft, verified, type Explanation, type PickedText } from "@/features/novel/expression";
import { newCameraRequestId, saveWordbookEntry } from "@/services/camera-translation/cameraTranslationService";

export const labels = {
    ko: ["표현 찾기", "뜻을 확인하고 있어요", "설명을 불러오지 못했습니다.", "다시 시도", "단어장 등록", "저장됨",
        "저장하지 못했습니다. 다시 시도해 주세요.", "닫기", "발음 듣기", "200자 이내로 선택해 주세요.", "일본어 음성을 사용할 수 없습니다."],
    en: ["Look up", "Looking up this expression…", "Could not load the explanation.", "Retry", "Save to wordbook",
        "Saved", "Could not save. Try again.", "Close", "Listen", "Select up to 200 characters.", "Japanese voice unavailable."]
};

/** 선택한 한 표현의 수명 동안만 요청과 발음 재생을 소유한다. 저장 재시도는 같은 키를 사용한다. */
export function ExpressionCard({ pick, base, revision, language, label, sessionId, close }: {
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
