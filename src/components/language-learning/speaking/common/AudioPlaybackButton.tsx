"use client";

import { formatDuration } from "@/utils/time/formatDuration";
import { Pause, Play } from "lucide-react";
import { useTranslations } from "next-intl";

import { useAudioPlayback } from "@/hooks/language-learning/speaking/useAudioPlayback";

/** 指定 URL の音声再生・停止を表示し、操作を再生フックへ渡す。速度指定を優先し、URL がなければ利用不可を表示する。 */
export function AudioPlaybackButton({
    url,
    slow = false,
    playbackRate,
    compact = false,
}: {
    url: string | null;
    slow?: boolean;
    playbackRate?: number;
    compact?: boolean;
}) {
    const t = useTranslations("LanguageLearning.speaking.audio");
    // URL の有無が変わってもフックの呼び出し順を維持し、音源がなければ操作を表示しない。
    const playback = useAudioPlayback(url);

    if (!url) {
        return (
            <span className="text-xs text-slate-400">
                {t("unavailable")}
            </span>
        );
    }

    return (
        <div className="inline-flex items-center gap-2">
            <button
                type="button"
                onClick={() => void playback.toggle(playbackRate ?? (slow ? 0.75 : 1))}
                disabled={playback.isLoading}
                aria-label={
                    playback.isPlaying
                        ? t("pause")
                        : slow
                            ? t("playSlow")
                            : t("play")
                }
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-black text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
            >
                {playback.isPlaying ? (
                    <Pause className="h-4 w-4" aria-hidden="true" />
                ) : (
                    <Play className="h-4 w-4" aria-hidden="true" />
                )}
                {!compact &&
                    (slow
                        ? t("slow")
                        : playback.isPlaying
                            ? t("pause")
                            : t("play"))}
            </button>
            {!compact && (
                <span className="text-xs tabular-nums text-slate-400">
                    {formatDuration(playback.currentTime)} / {formatDuration(playback.duration)}
                </span>
            )}
            {playback.error && (
                <span className="text-xs font-bold text-rose-500">
                    {t("failed")}
                </span>
            )}
        </div>
    );
}
