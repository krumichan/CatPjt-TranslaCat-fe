"use client";

import { Mic, Monitor, Users } from "lucide-react";
import { useTranslations } from "next-intl";

import { ServiceHeading } from "@/components/service-select/ServiceHeading";
import { GuideHelpLink } from "@/components/common/GuideHelpLink";
import { VoiceSessionHistory } from "@/components/voice/history/VoiceSessionHistory";
import { VoiceLiveSessionPanel } from "@/components/voice/session/VoiceLiveSessionPanel";
import { VoiceSessionSetup } from "@/components/voice/setup/VoiceSessionSetup";
import type { VoiceTranslationController } from "@/hooks/voice/useVoiceTranslationController";

interface VoiceTranslationViewProps {
    controller: VoiceTranslationController;
}

/** 音声翻訳の開始設定・ライブ状態・履歴を描画する。操作とエラーは渡されたコントローラーから取得する。 */
export function VoiceTranslationView({ controller }: VoiceTranslationViewProps) {
    const t = useTranslations("Voice");
    const liveError = controller.live.errorCode;
    const mode = controller.live.setup.mode;
    const ModeIcon = { MIC: Mic, MEDIA: Monitor, MEETING: Users }[mode];

    return (
        <div className="tc-workspace flex flex-col gap-4">
            <ServiceHeading title={t("title")} art="tm-sound"
                description={controller.live.session ? undefined : t("description")}>
                <GuideHelpLink topic="voice" variant="text" />
            </ServiceHeading>

            {liveError && (
                <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
                    {t(`error.${liveError}`)}
                </div>
            )}

            {/* 終了時に設定を再表示しても最終議事録と直前の発話が画面下に押し出されないようにする。 */}
            <VoiceLiveSessionPanel controller={controller.live} />
            <div className="tc-split">
                {(!controller.live.session || controller.live.session.status === "FAILED" || controller.live.phase === "PREPARING" || controller.live.phase === "COMPLETED") &&
                    controller.live.phase !== "COMPLETING" && (
                        <VoiceSessionSetup controller={controller.live} />
                    )}

                <div className="b-records">
                    {!controller.live.session && (
                        <section className="tc-panel b-wave">
                            <ModeIcon size={25} aria-hidden />
                            <h2>{t(`mode.${mode}.title`)}</h2>
                            {/* 待機時は音声を収集せず静止した波形を表示する。 */}
                            <div aria-hidden className="b-bars">
                                {Array.from({ length: 72 }, (_, i) => (
                                    <i key={i} style={{ height: 8 + 38 * Math.abs(Math.sin(i * .31) * Math.cos(i * .79)) }} />
                                ))}
                            </div>
                            <p>{t(`mode.${mode}.description`)}</p>
                        </section>
                    )}
                    <VoiceSessionHistory controller={controller.history} />
                </div>
            </div>
        </div>
    );
}
