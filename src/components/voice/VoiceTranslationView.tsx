"use client";

import { AudioLines } from "lucide-react";
import { useTranslations } from "next-intl";

import SectionHeader from "@/components/common/SectionHeader";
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

    return (
        <div className="mx-auto flex max-w-5xl flex-col gap-6 px-4 pb-12 pt-28">
            <SectionHeader
                title={t("title")}
                icon={<AudioLines className="h-6 w-6 text-blue-500" />}
            >
                <GuideHelpLink topic="voice" variant="text" />
            </SectionHeader>

            {!controller.live.session && (
                <p className="-mt-3 text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
                    {t("description")}
                </p>
            )}

            {liveError && (
                <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
                    {t(`error.${liveError}`)}
                </div>
            )}

            {/* 終了時に設定を再表示しても最終議事録と直前の発話が画面下に押し出されないようにする。 */}
            <VoiceLiveSessionPanel controller={controller.live} />
            {(!controller.live.session || controller.live.session.status === "FAILED" || controller.live.phase === "PREPARING" || controller.live.phase === "COMPLETED") &&
                controller.live.phase !== "COMPLETING" && (
                    <VoiceSessionSetup controller={controller.live} />
                )}

            <VoiceSessionHistory controller={controller.history} />
        </div>
    );
}
