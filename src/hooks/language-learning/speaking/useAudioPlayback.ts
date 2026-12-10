"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { speakingAudioService } from "@/services/language-learning/speakingAudioService";

/** 指定 URL の再生・一時停止と再生UIの状態を返す。初回の操作で音声を作り、URL 変更時にこのフックが確保した資源を解放する。 */
export function useAudioPlayback(url: string | null) {
    const audioRef = useRef<HTMLAudioElement | null>(null);
    const objectUrlRef = useRef<string | null>(null);
    const [isPlaying, setIsPlaying] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [currentTime, setCurrentTime] = useState(0);
    const [duration, setDuration] = useState(0);
    const [error, setError] = useState(false);

    // 音声を停止してから自分で作った URL を解放する。録音元が渡した URL の寿命は呼び出し元が管理する。
    const cleanup = useCallback(() => {
        audioRef.current?.pause();
        audioRef.current = null;
        if (objectUrlRef.current) {
            URL.revokeObjectURL(objectUrlRef.current);
            objectUrlRef.current = null;
        }
        setIsPlaying(false);
        setCurrentTime(0);
        setDuration(0);
    }, []);

    useEffect(() => cleanup, [cleanup, url]);

    // 既存の音声要素を優先し、サーバー URL に限って音声データの取得を行う。
    const ensureAudio = useCallback(async () => {
        if (!url) return null;
        if (audioRef.current) return audioRef.current;

        setIsLoading(true);
        setError(false);
        try {
            let audio: HTMLAudioElement;
            if (url.startsWith("blob:")) {
                // Local recorder previews are already browser-managed object URLs.
                // Do not send them through apiClient or revoke them here because
                // useSpeakingSessionController owns their lifecycle.
                audio = new Audio(url);
            } else {
                const blob = await speakingAudioService.load(url);
                const objectUrl = URL.createObjectURL(blob);
                audio = new Audio(objectUrl);
                objectUrlRef.current = objectUrl;
            }
            audioRef.current = audio;

            // 音声要素を確定してからイベントをつなぎ、ブラウザーの再生状況を画面へ反映する。
            audio.addEventListener("timeupdate", () => {
                setCurrentTime(audio.currentTime);
            });
            audio.addEventListener("loadedmetadata", () => {
                setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
            });
            audio.addEventListener("ended", () => {
                setIsPlaying(false);
                setCurrentTime(0);
            });
            audio.addEventListener("error", () => {
                setError(true);
                setIsPlaying(false);
            });
            return audio;
        } catch {
            setError(true);
            return null;
        } finally {
            setIsLoading(false);
        }
    }, [url]);

    // 音声を準備した後で一時停止または再開を判定し、開始が成功した場合だけ再生状態にする。
    const toggle = useCallback(
        async (playbackRate = 1) => {
            const audio = await ensureAudio();
            if (!audio) return;

            if (!audio.paused) {
                audio.pause();
                setIsPlaying(false);
                return;
            }

            audio.playbackRate = playbackRate;
            try {
                await audio.play();
                setIsPlaying(true);
            } catch {
                setError(true);
            }
        },
        [ensureAudio],
    );

    return {
        isPlaying,
        isLoading,
        currentTime,
        duration,
        error,
        toggle,
    };
}
