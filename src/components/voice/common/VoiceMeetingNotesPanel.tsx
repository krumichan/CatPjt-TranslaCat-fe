"use client";

import { Clipboard, FileText } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";

import { meetingOffset, unstoredMeetingSources } from "@/features/voice/session/voiceMeetingNotes";
import { getApiErrorCode } from "@/services/common/responseParser";
import { voiceSessionService } from "@/services/voice/voiceSessionService";
import type { VoiceLiveSegment, VoiceMeetingNotes } from "@/types/voice";

const errorKeys: Readonly<Record<string, "empty" | "limit" | "busy" | "timeout">> = {
    VOICE_MEETING_NOTES_EMPTY: "empty",
    VOICE_MEETING_NOTES_LIMIT: "limit",
    VOICE_MEETING_NOTES_BUSY: "busy",
    VOICE_MEETING_NOTES_TIMEOUT: "timeout",
};

interface VoiceMeetingNotesPanelProps {
    sessionId: string;
    finished: boolean;
    saveTranscript: boolean;
    hasSource: boolean;
    liveSegments?: VoiceLiveSegment[];
}

/** セッションの途中版と最終版を表示する。ライブ処理の完了を妨げず、画面を離れた要求は破棄する。 */
export function VoiceMeetingNotesPanel({
    sessionId, finished, saveTranscript, hasSource, liveSegments,
}: VoiceMeetingNotesPanelProps) {
    const t = useTranslations("Voice.notes");
    const requestRef = useRef<AbortController | null>(null);
    const autoRequested = useRef(false);
    const [autoOnEnd, setAutoOnEnd] = useState(false);
    const [pending, setPending] = useState(false);
    const [notes, setNotes] = useState<VoiceMeetingNotes | null>(null);
    const [error, setError] = useState<"empty" | "limit" | "busy" | "timeout" | "failed" | null>(null);
    const [copyStatus, setCopyStatus] = useState<"copied" | "copyFailed" | null>(null);

    useEffect(() => () => requestRef.current?.abort(), []);

    /** 確定原文の生成を一度だけ要求し、失敗しても前回表示した議事録を残す。 */
    const generate = useCallback(async () => {
        if (!hasSource || requestRef.current) return;

        // 保存済みの原文はサーバーで集める。終了時に消去された会話だけを画面から補う。
        const segments = finished && !saveTranscript && liveSegments
            ? unstoredMeetingSources(liveSegments)
            : undefined;
        const request = new AbortController();
        requestRef.current = request;
        const deadline = AbortSignal.timeout(65_000);
        setPending(true);
        setError(null);
        setCopyStatus(null);
        try {
            const result = await voiceSessionService.meetingNotes(
                sessionId, segments, AbortSignal.any([request.signal, deadline]),
            );
            if (!request.signal.aborted) setNotes(result);
        } catch (cause) {
            if (!request.signal.aborted) {
                const code = getApiErrorCode(cause);
                setError(deadline.aborted ? "timeout" : errorKeys[code ?? ""] ?? "failed");
            }
        } finally {
            requestRef.current = null;
            if (!request.signal.aborted) setPending(false);
        }
    }, [finished, hasSource, liveSegments, saveTranscript, sessionId]);

    useEffect(() => {
        if (!autoOnEnd || !finished || !hasSource || pending || notes?.finalVersion || autoRequested.current) return;

        // 途中版が作成中なら終了を待ち、確定した最後の発話を含む版を一回だけ生成する。
        const task = setTimeout(() => {
            autoRequested.current = true;
            void generate();
        }, 0);
        return () => clearTimeout(task);
    }, [autoOnEnd, finished, generate, hasSource, notes?.finalVersion, pending]);

    const topicText = notes?.topics.map((topic) => {
        const time = meetingOffset(topic.offsetMs);
        return `${time ? `[${time}] ` : ""}${topic.title}\n${topic.detail}`;
    });
    const sections = notes ? [
        { label: t("discussion"), content: topicText ?? [] },
        { label: t("decisions"), content: notes.decisions },
        { label: t("followUps"), content: notes.followUps },
        { label: t("openQuestions"), content: notes.openQuestions },
        { label: t("uncertainties"), content: notes.uncertainties },
    ].filter((section) => section.content.length) : [];
    const through = notes ? meetingOffset(notes.throughOffsetMs) : null;

    /** 見出しと本文をメモ帳にも貼れるプレーンテキストとしてコピーする。 */
    const copy = async () => {
        if (!notes) return;

        const text = [t(notes.finalVersion ? "finalVersion" : "liveVersion"), notes.overview,
            ...sections.map((section) => `${section.label}\n${section.content.join("\n\n")}`),
        ].join("\n\n");
        try {
            await navigator.clipboard.writeText(text);
            setCopyStatus("copied");
        } catch {
            setCopyStatus("copyFailed");
        }
    };

    return (
        <section className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h3 className="flex items-center gap-2 text-sm font-semibold">
                        <FileText aria-hidden className="h-4 w-4 text-blue-500" />{t("title")}
                    </h3>
                    <p className="mt-1 text-xs text-zinc-500">{t("description")}</p>
                </div>
                <button
                    type="button"
                    onClick={() => void generate()}
                    disabled={pending || !hasSource}
                    className="rounded-xl border border-zinc-300 px-3 py-2 text-sm font-medium disabled:opacity-50 dark:border-zinc-700"
                >
                    {t(pending ? "generating" : finished ? "generateFinal" : "generateLive")}
                </button>
            </div>

            {liveSegments && !finished && (
                <label className="mt-3 flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={autoOnEnd} onChange={(event) => setAutoOnEnd(event.target.checked)} />
                    {t("autoOnEnd")}
                </label>
            )}
            {error && <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-400">{t(error)}</p>}
            {pending && <p role="status" className="sr-only">{t("generating")}</p>}
            {notes && (
                <div className="mt-4 space-y-4 border-t border-zinc-200 pt-4 dark:border-zinc-800">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs text-zinc-500">
                            {t(notes.finalVersion ? "finalVersion" : "liveVersion")} · {t("coverage", { count: notes.segmentCount })}
                            {through && ` · ${t("through", { time: through })}`}
                        </p>
                        <button type="button" onClick={() => void copy()} className="inline-flex items-center gap-1 text-xs text-blue-600 dark:text-blue-300">
                            <Clipboard aria-hidden className="h-3.5 w-3.5" />{t("copy")}
                        </button>
                    </div>
                    {copyStatus && <p role="status" className="text-xs text-zinc-500">{t(copyStatus)}</p>}
                    <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{notes.overview}</p>
                    <details>
                        <summary className="cursor-pointer text-sm font-semibold">{t("details")}</summary>
                        <div className="mt-3 space-y-4">
                            {sections.map(({ label, content }) => (
                                <div key={label}>
                                    <h4 className="mb-1 text-sm font-semibold">{label}</h4>
                                    <ul className="space-y-2 pl-4 text-sm leading-relaxed">
                                        {content.map((text, index) => (
                                            <li key={index} className="list-disc whitespace-pre-wrap break-words">{text}</li>
                                        ))}
                                    </ul>
                                </div>
                            ))}
                        </div>
                    </details>
                </div>
            )}
        </section>
    );
}
