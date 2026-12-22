"use client";

import { useState } from "react";
import { Captions, Languages, Pause, Play, Repeat, RotateCcw, RotateCw } from "lucide-react";
import { playbackErrorLabel, readerLabels } from "@/features/novel/readerLabels";
import type { NovelReadAloud } from "@/hooks/novel/useNovelReadAloud";
import type { NovelTargetLanguage } from "@/features/novel/translationLanguage";

interface Props {
    audio: NovelReadAloud;
    locale: string;
    translated: boolean;
    targetLanguage?: NovelTargetLanguage;
    openingId?: string;
}

const transportButton = "inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-xl border border-zinc-300 bg-white px-1.5 hover:bg-indigo-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-40 dark:border-zinc-600 dark:bg-zinc-900 dark:hover:bg-zinc-700 dark:focus-visible:outline-indigo-300";
const toggleButton = transportButton + " aria-pressed:border-indigo-300 aria-pressed:bg-indigo-100 aria-pressed:text-indigo-800 dark:aria-pressed:border-indigo-700 dark:aria-pressed:bg-indigo-950 dark:aria-pressed:text-indigo-200";

// 회차의 누적 재생 위치를 분과 초로 표시한다.
function clockLabel(seconds: number) {
    const whole = Math.max(0, Math.floor(seconds));
    return Math.floor(whole / 60) + ":" + String(whole % 60).padStart(2, "0");
}

// 서버가 명시적으로 알린 상태를 우선한다. 첫 음원이 도착하기 전에는 버퍼를 확보했다고 표시하지 않는다.
function preparationLabel(audio: NovelReadAloud, labels: ReturnType<typeof readerLabels>) {
    if (audio.audioWait === "queue") return labels.audioQueue;
    if (audio.audioWait === "pending") return labels.audioPending;
    if (audio.audioWait === "reconnect") return labels.audioReconnect;
    if (audio.firstAudioPlayingMs !== null) return labels.preparing;
    return audio.firstAudioResponseMs === null ? labels.audioFirst : labels.audioBuffer;
}

/** 푸터의 전체 낭독 명령과 생성이 끝난 구간의 탐색을 제공한다. */
export default function NovelPlaybackControls({ audio, locale, translated, targetLanguage = "ko", openingId }: Props) {
    const labels = readerLabels(locale, targetLanguage);
    const [scrub, setScrub] = useState<{ language: string; seconds: number } | null>(null);
    const canPause = ["loading", "playing", "waiting"].includes(audio.status);
    const active = canPause || audio.status === "paused";
    const canSeek = audio.bufferedSeconds > 0;
    const position = Math.max(0, Math.min(audio.bufferedSeconds,
        scrub?.language === audio.language ? scrub.seconds : audio.positionSeconds));

    // 생성이 끝난 구간만 실제 시간으로 표시하고 아직 없는 음성은 예상 전체 길이에만 반영한다.
    const unprepared = Math.max(0, audio.plannedSegments - audio.bufferedSegments);
    const secondsPerLine = audio.bufferedSegments ? audio.bufferedSeconds / audio.bufferedSegments : 3;
    // 본문에서 중간으로 이동해도 전체 회차 길이를 유지한다. 아직 모르는 앞 구간은 준비된 색으로 칠하지 않는다.
    const estimated = unprepared + audio.skippedSegments > 0;
    const startSeconds = audio.skippedSegments * secondsPerLine;
    const estimate = startSeconds + audio.bufferedSeconds + unprepared * secondsPerLine;
    const timelineDuration = Math.max(1, active || canSeek ? estimate : 1);
    const cursorSeconds = active || canSeek ? startSeconds + position : 0;
    const startPercent = 100 * startSeconds / timelineDuration;
    const playedPercent = 100 * position / timelineDuration;
    const preparedPercent = 100 * audio.bufferedSeconds / timelineDuration;
    const status = audio.status === "loading" ? preparationLabel(audio, labels) : audio.status === "playing" ? labels.playing
        : audio.status === "paused" ? labels.paused : audio.status === "waiting" ? labels.waitingTranslation
            : audio.status === "ended" ? labels.ended : labels.audioIdle;

    const usingTranslation = audio.language !== "ja";

    // 언어 전환은 현재 미디어를 멈추고 선택한 언어로 준비 범위를 바꾼다.
    const changeLanguage = () => {
        setScrub(null);
        audio.setLanguage(usingTranslation ? "ja" : targetLanguage);
    };

    // 첫 재생은 열 때 준비한 위치와 동일하다. 회차가 끝난 뒤 재생하면 처음부터 다시 읽는다.
    const togglePlayback = () => {
        if (canPause) audio.pause();
        else if (audio.status === "paused") audio.resume();
        else if (audio.status === "error") audio.retry();
        else if (audio.status === "idle" && openingId) audio.read("from", openingId, audio.language);
        else audio.read("all", undefined, audio.language);
    };

    return <section aria-label={labels.audioSection} data-testid="novel-playback-controls"
        className="mx-auto max-w-3xl px-4 pb-3 pt-2 text-slate-900 sm:px-8 dark:text-slate-100">
        <div className="mt-3">
            <div className="relative flex h-6 items-center">
                <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 h-1.5 overflow-hidden rounded-full bg-slate-300 dark:bg-slate-700">
                    <div className="absolute h-full rounded-full bg-indigo-300 dark:bg-indigo-400" style={{ left: `${startPercent}%`, width: `${preparedPercent}%` }} />
                    <div className="absolute h-full rounded-full bg-indigo-700 dark:bg-indigo-200" style={{ left: `${startPercent}%`, width: `${playedPercent}%` }} />
                </div>
                <input type="range" min={0} max={timelineDuration} step="any"
                value={cursorSeconds} disabled={!canSeek} aria-label={labels.seek}
                aria-valuetext={clockLabel(cursorSeconds) + " / " + labels.preparedTo + " " + clockLabel(audio.bufferedSeconds)}
                onPointerDown={event => {
                    event.currentTarget.setPointerCapture(event.pointerId);
                    setScrub({ language: audio.language, seconds: Number(event.currentTarget.value) - startSeconds });
                }}
                onChange={event => {
                    const seconds = Number(event.currentTarget.value) - startSeconds;
                    if (scrub) setScrub({ language: audio.language, seconds });
                    else audio.seek(seconds);
                }}
                onPointerUp={event => {
                    if (canSeek) audio.seek(Number(event.currentTarget.value) - startSeconds);
                    setScrub(null);
                }}
                onPointerCancel={() => setScrub(null)}
                onLostPointerCapture={() => setScrub(null)}
                className="relative z-10 block h-6 w-full cursor-pointer appearance-none bg-transparent accent-indigo-600 disabled:cursor-default disabled:opacity-0 [&::-webkit-slider-runnable-track]:bg-transparent [&::-webkit-slider-thumb]:size-3.5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-indigo-600 dark:[&::-webkit-slider-thumb]:bg-indigo-200 [&::-moz-range-thumb]:size-3.5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-indigo-600 dark:[&::-moz-range-thumb]:bg-indigo-200" />
            </div>
            <div aria-hidden="true" className="flex justify-between gap-2 text-xs tabular-nums text-zinc-600 dark:text-zinc-300">
                <span>{clockLabel(cursorSeconds)}</span>
                <span title={(active || canSeek) && estimated ? labels.estimatedTime : undefined}>
                    {active || canSeek ? (estimated ? "≈ " : "") + clockLabel(timelineDuration) : "–:–"}
                </span>
            </div>
        </div>

        {/* 원문/번역, 뒤 10초, 재생, 앞 10초, 반복 순으로 같은 위치를 유지한다. */}
        <div className="mx-auto mt-2 grid max-w-md grid-cols-5 items-center justify-items-center">
            <button type="button" aria-label={labels.listenLanguage} aria-pressed={usingTranslation}
                title={usingTranslation ? labels.translatedAudio : labels.originalAudio}
                onClick={changeLanguage} className={toggleButton}>
                {usingTranslation ? <Captions size={21} aria-hidden="true" /> : <Languages size={21} aria-hidden="true" />}
            </button>
            <button type="button" aria-label={labels.rewind} title={labels.rewind}
                onClick={() => audio.seekBy(-10)} disabled={!canSeek || audio.positionSeconds <= 0} className={transportButton}>
                <RotateCcw size={21} aria-hidden="true" />
            </button>
            <button type="button" aria-label={canPause ? labels.pause : labels.resume}
                onClick={event => { if (event.detail <= 1) togglePlayback(); }}
                disabled={usingTranslation && !translated && audio.status === "idle"}
                className="grid size-16 place-items-center rounded-full bg-indigo-700 text-white shadow-md shadow-indigo-900/20 transition-colors hover:bg-indigo-600 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-40 dark:bg-indigo-200 dark:text-indigo-950 dark:hover:bg-indigo-100">
                {canPause ? <Pause size={25} aria-hidden="true" /> : <Play size={25} fill="currentColor" aria-hidden="true" />}
            </button>
            <button type="button" aria-label={labels.forward} title={labels.forward}
                onClick={() => audio.seekBy(10)} disabled={!canSeek || audio.positionSeconds >= audio.bufferedSeconds} className={transportButton}>
                <RotateCw size={21} aria-hidden="true" />
            </button>
            <button type="button" aria-pressed={audio.repeat} aria-label={audio.repeat ? labels.repeatEpisode : labels.playOnce}
                title={audio.repeat ? labels.repeatEpisode : labels.playOnce}
                onClick={() => audio.setRepeat(!audio.repeat)} className={toggleButton}>
                <Repeat size={21} aria-hidden="true" />
            </button>
        </div>

        <div className="flex items-center justify-center gap-3">
            <p role="status" data-testid="novel-playback-state" data-state={audio.status} data-wait={audio.audioWait ?? undefined}
                data-audio-delivery={JSON.stringify(audio.delivery ?? [])}
                data-first-audio-playable-ms={audio.firstAudioPlayableMs ?? undefined} data-first-audio-playing-ms={audio.firstAudioPlayingMs ?? undefined}
                data-first-audio-response-ms={audio.firstAudioResponseMs ?? undefined} data-first-audio-decode-ms={audio.firstAudioDecodeMs ?? undefined}
                data-first-audio-buffer-ms={audio.firstAudioBufferMs ?? undefined}
                data-first-audio-headers-ms={audio.firstAudioHeadersMs ?? undefined}
                data-first-audio-cache-hit={audio.firstAudioCacheHit ?? undefined} data-audio-gaps-ms={JSON.stringify(audio.gapsMs)}
                className={audio.status === "loading" || audio.status === "waiting"
                    ? "mt-2 text-xs text-indigo-700 dark:text-indigo-200" : "sr-only"}>{status}</p>
            {audio.status === "loading" && (
                <button type="button" onClick={audio.stop} className="min-h-11 px-2 text-xs font-semibold underline">
                    {labels.cancelAudio}
                </button>
            )}
        </div>
        {audio.error && <div role="alert" className="mt-2 text-xs text-red-700 dark:text-red-300">
            {playbackErrorLabel(audio.error, labels)}{" "}
            <button type="button" onClick={audio.retry} className="underline">{labels.retry}</button>
        </div>}
    </section>;
}
