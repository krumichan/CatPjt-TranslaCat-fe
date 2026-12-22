import { formatDuration } from "@/utils/time/formatDuration";
import { Pause, Play, Rabbit } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

/** 브라우저 재생 이벤트에 맞춰 현재 시간을 표시한다. 녹음 또는 지원 기록의 지연은 재생 표시를 바꾸지 않는다. */
export function ReferenceAudioPlayer({
    loading,
    playbackRate,
    onPlay,
}: {
    loading: boolean;
    playbackRate: number;
    onPlay: (audio: HTMLAudioElement, slow: boolean) => Promise<boolean>;
}) {
    const t = useTranslations("LanguageLearning.listening.session.audio");
    const audioRef = useRef<HTMLAudioElement>(null);
    const [playing, setPlaying] = useState(false);
    const [current, setCurrent] = useState(0);
    const [duration, setDuration] = useState(0);

    // 재생 중 같은 속도로 누르면 중지하고, 다른 속도는 현재 위치를 유지한 채 바꾼다.
    const play = async (slow: boolean) => {
        if (!audioRef.current) return;
        if (playing && playbackRate === (slow ? 0.75 : 1)) {
            audioRef.current.pause();
            setPlaying(false);
            return;
        }
        await onPlay(audioRef.current, slow);
    };

    return (
        <section className="rounded-3xl border border-blue-100 bg-blue-50/70 p-5 dark:border-blue-400/15 dark:bg-blue-500/10" data-testid="listening-reference-audio">
            <audio
                ref={audioRef}
                preload="none"
                onPlaying={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
                onEnded={() => setPlaying(false)}
                onTimeUpdate={(event) => setCurrent(event.currentTarget.currentTime)}
                onDurationChange={(event) => setDuration(Number.isFinite(event.currentTarget.duration) ? event.currentTarget.duration : 0)}
            />
            <div className="flex flex-wrap items-center gap-3">
                <button type="button" onClick={() => void play(false)} disabled={loading} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-black text-white hover:bg-blue-500 disabled:opacity-50">
                    {playing && playbackRate === 1 ? <Pause className="h-4 w-4" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />}
                    {t("play")}
                </button>
                <button type="button" onClick={() => void play(true)} disabled={loading} className="inline-flex items-center gap-2 rounded-xl border border-blue-200 bg-white px-4 py-2.5 text-sm font-black text-blue-700 hover:bg-blue-50 disabled:opacity-50 dark:border-blue-400/20 dark:bg-white/5 dark:text-blue-200">
                    {playing && playbackRate === 0.75 ? <Pause className="h-4 w-4" aria-hidden="true" /> : <Rabbit className="h-4 w-4" aria-hidden="true" />}
                    {t("slow")}
                </button>
                <p className="text-xs font-bold text-blue-700/70 dark:text-blue-200/70" aria-live="polite">
                    {formatDuration(current)} / {formatDuration(duration)} · {playbackRate}x
                </p>
            </div>
            <p className="mt-3 text-xs text-blue-700/70 dark:text-blue-200/70">{t("notice")}</p>
        </section>
    );
}
