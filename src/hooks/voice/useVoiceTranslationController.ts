"use client";

import { useVoiceHistory } from "@/hooks/voice/useVoiceHistory";
import { useVoiceLiveSession } from "@/hooks/voice/useVoiceLiveSession";

/** ライブ音声翻訳と保存履歴の操作をまとめて返す。完了したセッションの履歴はサーバーから読み直す。 */
export function useVoiceTranslationController() {
    const history = useVoiceHistory();

    const live = useVoiceLiveSession({ onCompleted: history.reload });

    return { live, history };
}

export type VoiceTranslationController = ReturnType<
    typeof useVoiceTranslationController
>;
