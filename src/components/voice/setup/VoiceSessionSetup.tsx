"use client";

import { Mic, Monitor, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import { useSyncExternalStore, type ChangeEvent } from "react";
import { GuideHelpLink } from "@/components/common/GuideHelpLink";
import { VoiceMeetingLanguages } from "@/components/voice/setup/VoiceMeetingLanguages";

import type { VoiceLiveSessionController } from "@/hooks/voice/useVoiceLiveSession";
import { cn } from "@/lib/utils";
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
        <section className="tc-panel rounded-[18px] border border-[var(--tc-ocean-border)] bg-[var(--tc-panel)] p-4 sm:p-6">
            <div className="mb-6">
                <div className="flex items-center gap-1">
                    <h2 className="text-lg font-bold">{t("setup.title")}</h2>
                    <GuideHelpLink topic="voice/input-modes" />
                </div>
                <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                    {t("setup.description")}
                </p>
            </div>

            {setup.mode !== "MIC" && (
                <div className="mb-4 rounded-xl bg-blue-50 p-4 text-sm leading-relaxed text-blue-900 dark:bg-blue-950/30 dark:text-blue-200">
                    <p className="font-semibold">{t("setup.shareAudioTitle")}</p>
                    <p className="mt-1">{t("setup.shareAudioHelp")}</p>
                    <p className="mt-1">{t("setup.meetingAudioHelp")}</p>
                </div>
            )}

            <div className="grid gap-3 md:grid-cols-3" role="radiogroup" aria-label={t("setup.modeLabel")}>
                {MODES.map(({ value, icon: Icon }) => {
                    const selected = setup.mode === value;
                    return (
                        <button
                            key={value}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            onClick={() => controller.updateSetup("mode", value)}
                            disabled={!supports(value) || controller.isBusy || controller.phase === "STREAMING"}
                            className={cn(
                                "rounded-2xl border p-3 text-left transition disabled:cursor-not-allowed disabled:bg-slate-500/10",
                                selected
                                    ? "border-[var(--tc-service-voice)] bg-orange-50 dark:bg-orange-950/30"
                                    : "border-zinc-200 hover:border-zinc-400 dark:border-zinc-800",
                            )}
                        >
                            <div className="flex items-center gap-2 font-semibold">
                                <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                                <span>{t(`mode.${value}.title`)}</span>
                            </div>
                            <div className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                                {supports(value) ? t(`mode.${value}.description`) : t("error.MEDIA_DEVICE_UNSUPPORTED")}
                            </div>
                        </button>
                    );
                })}
            </div>

            <div className="mt-6 space-y-2 text-sm">
                <label htmlFor="voice-processing-mode" className="block font-medium">
                    {t("processing.label")}
                </label>
                <select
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
                </select>
                <p id="voice-processing-description" className="text-zinc-500 dark:text-zinc-400">
                    {t(`processing.${setup.processingMode}.description`)}
                </p>
            </div>

            <div className="mt-6 grid gap-5 md:grid-cols-2">
                <div className="space-y-2 text-sm font-medium">
                    <div className="flex items-center gap-1">
                        <label htmlFor="voice-source-language-mode">{t("setup.sourceLanguageMode")}</label>
                        <GuideHelpLink topic="voice/languages-storage" />
                    </div>
                    <select
                        id="voice-source-language-mode"
                        value={setup.sourceLanguageMode}
                        onChange={(event: ChangeEvent<HTMLSelectElement>) =>
                            controller.updateSetup(
                                "sourceLanguageMode",
                                event.target.value as "AUTO" | "MANUAL",
                            )
                        }
                        disabled={controller.isBusy || controller.phase === "STREAMING"}
                        className="w-full rounded-xl border border-zinc-300 bg-transparent px-3 py-2 dark:border-zinc-700"
                    >
                        <option value="AUTO">{t("sourceMode.AUTO")}</option>
                        <option value="MANUAL">{t("sourceMode.MANUAL")}</option>
                    </select>
                    {setup.sourceLanguageMode === "AUTO" && (
                        <p className="text-xs font-normal text-zinc-500 dark:text-zinc-400">{t("sourceMode.mixedHelp")}</p>
                    )}
                </div>

                <label className="space-y-2 text-sm font-medium">
                    <span className="flex min-h-11 items-center">{t("setup.targetLanguage")}</span>
                    <select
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
                    </select>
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
                            <select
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
                            </select>
                        </label>
                    ))}
                </div>
            )}

            <label className="mt-5 flex items-center gap-3 text-sm">
                <input
                    type="checkbox"
                    checked={setup.saveTranscript}
                    onChange={(event: ChangeEvent<HTMLInputElement>) =>
                        controller.updateSetup("saveTranscript", event.target.checked)
                    }
                    disabled={controller.isBusy || controller.phase === "STREAMING"}
                    className="h-4 w-4 rounded"
                />
                <span>
                    <strong>{t("setup.saveTranscript")}</strong>
                    <span className="ml-2 text-zinc-500 dark:text-zinc-400">
                        {t("setup.saveTranscriptDescription")}
                    </span>
                </span>
            </label>

            <div className="mt-6 flex justify-end">
                {controller.phase === "PREPARING" && (
                    <button type="button" onClick={() => void controller.reset()} className="mr-3 rounded-2xl border border-zinc-300 px-6 py-3 font-semibold dark:border-zinc-700">
                        {t("action.cancel")}
                    </button>
                )}
                <button
                    type="button"
                    onClick={() => void controller.start()}
                    disabled={!supports(setup.mode) || !controller.canStart || controller.isBusy}
                    className="w-full rounded-xl bg-[#a84f2d] px-6 sm:w-auto py-3 font-semibold text-white transition hover:bg-[#8f4225] disabled:cursor-not-allowed disabled:opacity-50"
                >
                    {controller.phase === "PREPARING"
                        ? t("action.preparing")
                        : t("action.start")}
                </button>
            </div>
        </section>
    );
}
