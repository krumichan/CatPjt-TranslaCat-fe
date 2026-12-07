"use client";

import { useLazyAudioResource } from "@/hooks/language-learning/common/useLazyAudioResource";
import { Headphones, Play } from "lucide-react";
import { useTranslations } from "next-intl";

import { listeningService } from "@/services/language-learning/listeningService";
import type { ListeningAudioAvailability } from "@/types/language-learning/listening";

/** 公開済みの原文と再生可能な音声だけを復習用に表示する。 */
export function ListeningReferenceAudioPlayer({ itemId, sourceText, audio }: {
    itemId: number;
    sourceText?: string | null;
    audio?: ListeningAudioAvailability;
}) {
    const t = useTranslations("LanguageLearning.listening.result");
    const history = useTranslations("LanguageLearning.history.listening");
    const canReplay = !audio || (audio.available && !audio.expired);
    const { url, loading, failed, load } = useLazyAudioResource({
        resourceId: itemId,
        fetcher: listeningService.fetchReferenceAudio,
        enabled: canReplay,
    });

    return (
        <div className="rounded-2xl border border-blue-100 bg-blue-50/70 p-4 dark:border-blue-400/15 dark:bg-blue-500/10" data-testid={`listening-result-reference-audio-${itemId}`}>
            <div className="flex flex-wrap items-center gap-3">
                <Headphones className="h-4 w-4 text-blue-600 dark:text-blue-300" aria-hidden="true" />
                <p className="text-sm font-black text-blue-900 dark:text-blue-100">{t("referenceAudioTitle")}</p>
                {!url && canReplay && (
                    <button type="button" onClick={() => void load()} disabled={loading} className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-xs font-black text-white hover:bg-blue-500 disabled:opacity-50">
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        {loading ? t("referenceAudioLoading") : t("referenceAudioPlay")}
                    </button>
                )}
            </div>
            {audio?.expired && (
                <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{history("referenceAudioExpired")}</p>
            )}
            {audio && !audio.expired && !audio.available && (
                <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{t("referenceAudioFailed")}</p>
            )}
            {sourceText && (
                <div className="mt-3 rounded-xl bg-white/60 p-3 dark:bg-white/5">
                    <p className="mb-1 text-xs font-semibold text-slate-500 dark:text-slate-400">{t("transcript")}</p>
                    <p className="whitespace-pre-wrap text-sm leading-7 text-slate-800 dark:text-slate-200">{sourceText}</p>
                </div>
            )}
            {url && canReplay && <audio controls preload="none" src={url} className="mt-3 w-full" />}
            {failed && <p role="alert" className="mt-2 text-xs font-bold text-rose-600 dark:text-rose-300">{t("referenceAudioFailed")}</p>}
        </div>
    );
}
