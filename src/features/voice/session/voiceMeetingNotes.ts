import type { VoiceLiveSegment, VoiceMeetingNoteSource } from "@/types/voice";

const uncertainLanguageCodes = new Set([
    "VOICE_AI_LANGUAGE_MISMATCH",
    "VOICE_AI_LANGUAGE_UNDETERMINED",
    "VOICE_AI_UNSUPPORTED_LANGUAGE",
]);

/** 保存を無効にした終了済みセッション向けに、画面に残る確定原文だけを取り出す。 */
export function unstoredMeetingSources(segments: VoiceLiveSegment[]): VoiceMeetingNoteSource[] {
    return segments.filter((segment) => segment.sourceText.trim()).map((segment) => ({
        channel: segment.channel,
        offsetMs: segment.startedAtOffsetMs ?? null,
        sourceText: segment.sourceText,
        uncertain: segment.errorStage === "LANGUAGE" || uncertainLanguageCodes.has(segment.errorCode ?? ""),
    }));
}

/** セッション開始からの分・秒を返す。不明な時刻は表示しない。 */
export function meetingOffset(offsetMs: number | null): string | null {
    if (offsetMs === null) return null;

    const seconds = Math.floor(offsetMs / 1000);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
