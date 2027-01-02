"use client";

import { Choice } from "@/components/common/Choice";
import { Mic, Monitor, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import { useSyncExternalStore, type ChangeEvent } from "react";
import { GuideHelpLink } from "@/components/common/GuideHelpLink";
import { VoiceMeetingLanguages } from "@/components/voice/setup/VoiceMeetingLanguages";

import type { VoiceLiveSessionController } from "@/hooks/voice/useVoiceLiveSession";

import type { VoiceChannel, VoiceLanguage, VoiceMode, VoiceProcessingMode } from "@/types/voice";

const MODES: { value: VoiceMode; icon: typeof Mic }[] = [
    { value: "MIC", icon: Mic },
    { value: "MEDIA", icon: Monitor },
    { value: "MEETING", icon: Users },
];

// 権限の要求は開始操作まで行わず、ブラウザーに存在する取得 API だけを確認する。
const subscribeCapabilities = () => () => undefined;
const hasDisplay = () => typeof navigator.mediaDevices?.getDisplayMedia === "function";
const hasMicrophone = () => typeof navigator.mediaDevices?.getUserMedia === "function";
const serverCapability = () => true;

const LANGUAGES: VoiceLanguage[] = ["ko", "ja", "en"];
const PROCESSING_MODES: VoiceProcessingMode[] = ["FREE", "LIVE", "LIVE_ENHANCED", "FINAL"];

interface VoiceSessionSetupProps {
    controller: VoiceLiveSessionController;
}

/** 音声翻訳を開始する前のモード・言語・履歴保存設定を表示する。変更・開始は渡されたコントローラーに委ねる。 */
export function VoiceSessionSetup({ controller }: VoiceSessionSetupProps) {
    const t = useTranslations("Voice");
    const { setup, channels } = controller;
    const display = useSyncExternalStore(subscribeCapabilities, hasDisplay, serverCapability);
    const microphone = useSyncExternalStore(subscribeCapabilities, hasMicrophone, serverCapability);

    // 会議にはマイクと共有音声の両方が必要になる。
    const supports = (mode: VoiceMode) =>
        (mode === "MIC" || display) && (mode === "MEDIA" || microphone);

    return (
        <section className="b-voice tc-panel rounded-[18px] border border-[var(--tc-ocean-border)] bg-[var(--tc-panel)] p-4 sm:p-6">
            <div className="b-voice-title">
                <div className="flex items-center gap-1">
                    <h2 className="text-lg font-bold">{t("setup.title")}</h2>
                    <GuideHelpLink topic="voice/input-modes" />
                </div>
                <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                    {t("setup.description")}
                </p>
            </div>

            {setup.mode !== "MIC" && (
                <details className="b-notice">
                    <summary>{t("setup.shareAudioTitle")}</summary>
                    <p className="mt-1">{t("setup.shareAudioHelp")}</p>
                    <p className="mt-1">{t("setup.meetingAudioHelp")}</p>
                </details>
            )}

            <div className="tc-tabs b-modes" role="radiogroup" aria-label={t("setup.modeLabel")}>
                {MODES.map(({ value }) => {
                    const selected = setup.mode === value;
                    return (
                        <button
                            key={value}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            onClick={() => controller.updateSetup("mode", value)}
                            disabled={!supports(value) || controller.isBusy || controller.phase === "STREAMING"}
                            className="b-mode"
                            data-on={selected}
                            title={supports(value) ? t(`mode.${value}.description`) : t("error.MEDIA_DEVICE_UNSUPPORTED")}
                        >
                            {t(`mode.${value}.title`)}
                        </button>
                    );
                })}
            </div>

            <div className="b-line">
                <label htmlFor="voice-processing-mode" className="block font-medium">
                    {t("processing.label")}
                </label>
                <Choice
                    id="voice-processing-mode"
                    aria-describedby="voice-processing-description"
                    value={setup.processingMode}
                    onChange={(event) => controller.updateSetup("processingMode", event.target.value as VoiceProcessingMode)}
                    disabled={controller.isBusy || controller.phase === "STREAMING"}
                    className="w-full rounded-xl border border-zinc-300 bg-transparent px-3 py-2 dark:border-zinc-700"
                >
                    {PROCESSING_MODES.map((mode) => (
                        <option key={mode} value={mode} disabled={!controller.processingModes[mode]}>
                            {t(`processing.${mode}.title`)}
                            {!controller.processingModes[mode] && ` · ${t(mode === "FREE" ? "processing.unavailable" : "processing.adminOnly")}`}
                        </option>
                    ))}
                </Choice>
                <p id="voice-processing-description" className="text-zinc-500 dark:text-zinc-400">
                    {t(`processing.${setup.processingMode}.description`)}
                </p>
            </div>

            <div className="b-languages">
                <div className="b-line">
                    <div className="flex items-center gap-1">
                        <span>{t("setup.sourceLanguageMode")}</span>
                        <GuideHelpLink topic="voice/languages-storage" />
                    </div>
                    <div className="tc-tabs" id="voice-source-language-mode" role="group" aria-label={t("setup.sourceLanguageMode")}>
                        {(["AUTO", "MANUAL"] as const).map((mode) => (
                            <button key={mode} type="button" aria-pressed={setup.sourceLanguageMode === mode}
                                disabled={controller.isBusy || controller.phase === "STREAMING"}
                                onClick={() => controller.updateSetup("sourceLanguageMode", mode)}>
                                {t(`sourceMode.${mode}`)}
                            </button>
                        ))}
                    </div>
                    {setup.sourceLanguageMode === "AUTO" && (
                        <p className="text-xs font-normal text-zinc-500 dark:text-zinc-400">{t("sourceMode.mixedHelp")}</p>
                    )}
                </div>

                <label className="b-line">
                    <span className="flex min-h-11 items-center">{t("setup.targetLanguage")}</span>
                    <Choice
                        value={setup.targetLanguage}
                        onChange={(event: ChangeEvent<HTMLSelectElement>) =>
                            controller.updateSetup(
                                "targetLanguage",
                                event.target.value as VoiceLanguage,
                            )
                        }
                        disabled={controller.isBusy || controller.phase === "STREAMING"}
                        className="w-full rounded-xl border border-zinc-300 bg-transparent px-3 py-2 dark:border-zinc-700"
                    >
                        {LANGUAGES.map((language) => (
                            <option key={language} value={language}>
                                {t(`language.${language}`)}
                            </option>
                        ))}
                    </Choice>
                </label>
            </div>

            {setup.sourceLanguageMode === "AUTO" && (
                <VoiceMeetingLanguages
                    languages={LANGUAGES}
                    target={setup.targetLanguage}
                    selected={setup.meetingLanguages}
                    disabled={controller.isBusy || controller.phase === "STREAMING"}
                    onChange={(languages) => controller.updateSetup("meetingLanguages", languages)}
                />
            )}

            {setup.sourceLanguageMode === "MANUAL" && (
                <div className="mt-5 grid gap-4 md:grid-cols-2">
                    {channels.map((channel: VoiceChannel) => (
                        <label key={channel} className="space-y-2 text-sm font-medium">
                            <span>{t(`channel.${channel}`)}</span>
                            <Choice
                                value={setup.manualSourceLanguages[channel] ?? "ja"}
                                onChange={(event: ChangeEvent<HTMLSelectElement>) =>
                                    controller.setManualSourceLanguage(
                                        channel,
                                        event.target.value as VoiceLanguage,
                                    )
                                }
                                disabled={controller.isBusy || controller.phase === "STREAMING"}
                                className="w-full rounded-xl border border-zinc-300 bg-transparent px-3 py-2 dark:border-zinc-700"
                            >
                                {LANGUAGES.map((language) => (
                                    <option key={language} value={language}>
                                        {t(`language.${language}`)}
                                    </option>
                                ))}
                            </Choice>
                        </label>
                    ))}
                </div>
            )}

            <label className="b-line b-save">
                <input
                    type="checkbox"
                    checked={setup.saveTranscript}
                    onChange={(event: ChangeEvent<HTMLInputElement>) =>
                        controller.updateSetup("saveTranscript", event.target.checked)
                    }
                    disabled={controller.isBusy || controller.phase === "STREAMING"}
                    className="b-toggle" role="switch"
                />
                <span>
                    <strong>{t("setup.saveTranscript")}</strong>
                    <span className="ml-2 text-zinc-500 dark:text-zinc-400">
                        {t("setup.saveTranscriptDescription")}
                    </span>
                </span>
            </label>

            <div className="b-voice-start">
                {controller.phase === "PREPARING" && (
                    <button type="button" onClick={() => void controller.reset()} className="tc-btn mr-3">
                        {t("action.cancel")}
                    </button>
                )}
                <button
                    type="button"
                    onClick={() => void controller.start()}
                    disabled={!supports(setup.mode) || !controller.canStart || controller.isBusy}
                    className="tc-btn tc-fill"
                >
                    {controller.phase === "PREPARING"
                        ? t("action.preparing")
                        : t("action.start")}
                </button>
            </div>
        </section>
    );
}
