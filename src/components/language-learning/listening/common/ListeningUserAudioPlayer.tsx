"use client";

import { useLazyAudioResource } from "@/hooks/language-learning/common/useLazyAudioResource";

import { listeningService } from "@/services/language-learning/listeningService";

interface ListeningUserAudioPlayerProps {
    taskResponseId: number;
    available: boolean;
    expired: boolean;
    loadLabel: string;
    loadingLabel: string;
    errorLabel: string;
}

/**
 * 指定された回答の録音が利用可能で保持期間内なら、ボタン操作に応じて録音を取得する。取得後にプレーヤーを表示し、失敗時は警告を出す。
 */
export function ListeningUserAudioPlayer({
    taskResponseId,
    available,
    expired,
    loadLabel,
    loadingLabel,
    errorLabel,
}: ListeningUserAudioPlayerProps) {
    // 回答 ID に紐づく録音だけを取得し、利用不可や期限切れの録音には要求を送らない。
    const { url: audioUrl, loading, failed, load } = useLazyAudioResource({
        resourceId: taskResponseId,
        fetcher: listeningService.fetchUserAudio,
        enabled: available && !expired,
    });

    if (!available || expired) return null;

    return (
        <div className="mt-3">
            {audioUrl ? (
                <audio
                    controls
                    src={audioUrl}
                    className="w-full"
                    aria-label={loadLabel}
                    data-testid={`listening-user-audio-${taskResponseId}`}
                />
            ) : (
                <button
                    type="button"
                    onClick={() => void load()}
                    disabled={loading}
                    className="rounded-xl bg-blue-600 px-3 py-2 text-xs font-black text-white disabled:opacity-50"
                >
                    {loading ? loadingLabel : loadLabel}
                </button>
            )}
            {failed && (
                <p role="alert" className="mt-2 text-xs font-bold text-rose-600 dark:text-rose-300">
                    {errorLabel}
                </p>
            )}
        </div>
    );
}
