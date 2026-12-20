"use client";

import type { VoiceChannel } from "@/types/voice";
import { useTranslations } from "next-intl";

/** 音声チャンネルの待機状態と途中の発話を表示する。 */
export function VoiceListeningCard({
    channel,
    sequence,
    partial,
    detectedLanguage,
    targetLanguage,
    translatedText,
    active = true,
}: {
    channel: VoiceChannel;
    sequence: number | null;
    partial: string;
    detectedLanguage?: string | null;
    targetLanguage?: string;
    translatedText?: string | null;
    active?: boolean;
}) {
    const t = useTranslations("Voice");

    return (
        <article
            data-testid={active ? `voice-listening-${channel}` : `voice-preview-${channel}-${sequence}`}
            className="rounded-xl border border-blue-400 bg-blue-50 px-3 py-2 text-blue-950 [overflow-wrap:anywhere] dark:border-blue-700 dark:bg-blue-950/40 dark:text-blue-100"
        >
            <div className="mb-1 flex flex-wrap items-center gap-2 text-xs">
                <span className="font-semibold">{t(`channel.${channel}`)}</span>
                {sequence !== null && <span className="text-blue-600 dark:text-blue-300">#{sequence}</span>}
                <span className="rounded-full bg-blue-600 px-2 py-0.5 font-semibold text-white dark:bg-blue-500">
                    {t(active ? "live.listening" : "live.finalizing")}
                </span>
            </div>
            <p lang={partial ? detectedLanguage ?? undefined : undefined} className="whitespace-pre-wrap text-sm leading-5 text-blue-900 dark:text-blue-200">
                {partial || t("live.recognizing")}
            </p>
            {translatedText && (
                <p className="mt-1 whitespace-pre-wrap text-base font-medium leading-6">
                    <span className="mr-2 inline-block text-xs font-semibold text-blue-700 dark:text-blue-300">
                        {t("live.provisionalTranslation")}
                    </span>
                    <span lang={targetLanguage}>{translatedText}</span>
                </p>
            )}
        </article>
    );
}
