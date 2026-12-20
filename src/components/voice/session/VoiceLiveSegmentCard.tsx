"use client";

import { VoiceReadingText } from "@/components/voice/common/VoiceReadingText";
import { voiceErrorMessageKey } from "@/features/voice/session/voiceErrorMessage";
import type { VoiceLiveSegment } from "@/types/voice";
import { useTranslations } from "next-intl";

/** 原文と訳文を一つの発話として表示する。複数入力や失敗時は画面にもチャンネルと番号を残す。 */
export function VoiceLiveSegmentCard({
    segment,
    showChannel = false,
}: {
    segment: VoiceLiveSegment;
    showChannel?: boolean;
}) {
    const t = useTranslations("Voice");
    const label = `${t(`channel.${segment.channel}`)} #${segment.utteranceSequence}`;

    return (
        <article
            data-testid={`voice-result-${segment.channel}-${segment.utteranceSequence}`}
            aria-label={label}
            title={label}
            className="rounded-xl border border-zinc-200 px-3 py-2 [overflow-wrap:anywhere] dark:border-zinc-800"
        >
            {(showChannel || segment.errorCode) && (
                <p className="mb-0.5 text-xs font-medium text-zinc-500 dark:text-zinc-400">{label}</p>
            )}
            {segment.sourceText && (
                <p lang={segment.detectedLanguage ?? undefined} className="mb-1 text-sm leading-5 text-slate-600 dark:text-slate-300">
                    <VoiceReadingText text={segment.sourceText} tokens={segment.sourceReadingTokens} />
                </p>
            )}
            <div aria-live="polite">
                {segment.translatedText ? (
                    <p lang={segment.targetLanguage} className="whitespace-pre-wrap text-base font-medium leading-6">
                        {segment.translatedText}
                    </p>
                ) : segment.provisionalTranslation ? (
                    <p className="whitespace-pre-wrap text-base font-medium leading-6">
                        <span className="mr-2 text-xs font-semibold text-blue-700 dark:text-blue-300">
                            {t("live.provisionalTranslation")}
                        </span>
                        <span lang={segment.targetLanguage}>{segment.provisionalTranslation}</span>
                    </p>
                ) : segment.translationSkipped ? (
                    <p className="text-sm text-zinc-500">{t("live.translationSkipped")}</p>
                ) : segment.errorCode ? (
                    <p className="text-sm text-red-500">
                        {t(voiceErrorMessageKey(segment.errorCode, segment.errorStage))}
                    </p>
                ) : (
                    <p className="text-sm text-zinc-500">{t("live.translating")}</p>
                )}
            </div>
        </article>
    );
}
