"use client";

import { ask } from "@/components/common/PromptHost";
import { VoiceHistorySegment } from "@/components/voice/history/VoiceHistorySegment";
import { VoiceMeetingNotesPanel } from "@/components/voice/common/VoiceMeetingNotesPanel";
import type { VoiceHistoryController } from "@/hooks/voice/useVoiceHistory";
import type { VoiceSessionResponse } from "@/types/voice";
import { Pencil, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, type ChangeEvent } from "react";

// 時刻はブラウザーのロケールで表示する。空値はハイフン、解釈できない値は元の文字列を返す。
function formatDate(value: string | null) {
    if (!value) return "-";

    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

/** 履歴のセッション項目を表示し、選択・タイトル変更・削除を共有コントローラーに渡す。処理中は対象セッションを区別する。 */
export function VoiceHistoryItem({
    item,
    controller,
}: {
    item: VoiceSessionResponse;
    controller: VoiceHistoryController;
}) {
    const t = useTranslations("Voice");
    const [editing, setEditing] = useState(false);
    const [title, setTitle] = useState(item.title ?? "");
    const selected = controller.selectedSessionId === item.id;
    const busy = controller.actionSessionId === item.id;

    // 保存応答を受けてから編集状態を閉じ、失敗時は修正できる状態を残す。
    const saveTitle = async () => {
        const saved = await controller.renameSession(item.id, title);
        if (saved) setEditing(false);
    };

    const remove = async () => {
        if (!await ask(t("history.deleteConfirm"))) return;

        await controller.deleteSession(item.id);
    };

    return (
        <article className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <button
                    type="button"
                    className="min-w-0 flex-1 text-left"
                    onClick={() => void controller.toggleSession(item.id)}
                >
                    <div className="truncate font-semibold">
                        {item.title || t("history.untitled")}
                    </div>
                    <div className="mt-1 text-xs text-zinc-500">
                        {t(`mode.${item.mode}.title`)} · {formatDate(item.completedAt ?? item.createdAt)}
                    </div>
                    <div className="mt-1 text-xs text-zinc-400">
                        {t("history.processedAudio", {
                            seconds: Math.round(item.processedAudioMs / 1000),
                        })}
                    </div>
                </button>
                <div className="flex gap-1">
                    <button
                        type="button"
                        aria-label={t("history.rename")}
                        onClick={() => setEditing((current) => !current)}
                        disabled={busy}
                        className="rounded-lg p-2 hover:bg-zinc-100 dark:hover:bg-zinc-900"
                    >
                        <Pencil className="h-4 w-4" />
                    </button>
                    <button
                        type="button"
                        aria-label={t("history.delete")}
                        onClick={() => void remove()}
                        disabled={busy || controller.loadingSessionId === item.id}
                        className="rounded-lg p-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30"
                    >
                        <Trash2 className="h-4 w-4" />
                    </button>
                </div>
            </div>

            {editing && (
                <div className="mt-4 flex gap-2">
                    <input
                        value={title}
                        onChange={(event: ChangeEvent<HTMLInputElement>) => setTitle(event.target.value)}
                        maxLength={100}
                        className="min-w-0 flex-1 rounded-xl border border-zinc-300 bg-transparent px-3 py-2 text-sm dark:border-zinc-700"
                        placeholder={t("history.titlePlaceholder")}
                    />
                    <button
                        type="button"
                        onClick={() => void saveTitle()}
                        disabled={busy}
                        className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
                    >
                        {t("history.saveTitle")}
                    </button>
                </div>
            )}

            {selected && (
                <div className="mt-4 border-t border-zinc-100 pt-4 dark:border-zinc-900">
                    {controller.loadingSessionId === item.id && !controller.selectedSegments.length ? (
                        <p className="text-sm text-zinc-500">{t("history.loadingSegments")}</p>
                    ) : controller.selectedSegments.length > 0 ? (
                        <div className="space-y-2">
                            {item.processingMode !== "FREE" && <VoiceMeetingNotesPanel
                                sessionId={item.id}
                                finished
                                saveTranscript={item.saveTranscript}
                                hasSource={controller.hasMoreSegments
                                    || controller.selectedSegments.some((segment) => Boolean(segment.sourceText?.trim()))}
                            />}
                            {controller.selectedSegments.map((segment) => (
                                <VoiceHistorySegment
                                    key={segment.id}
                                    sessionId={item.id}
                                    allowRetry={item.processingMode !== "FREE"}
                                    segment={segment}
                                    controller={controller}
                                />
                            ))}
                            {controller.hasMoreSegments && (
                                <button
                                    type="button"
                                    onClick={() => void controller.loadMoreSegments()}
                                    disabled={controller.loadingSessionId === item.id}
                                    className="w-full rounded-xl border border-zinc-300 py-2 text-sm dark:border-zinc-700"
                                >
                                    {t(controller.loadingSessionId === item.id ? "history.loadingSegments" : "history.loadMore")}
                                </button>
                            )}
                        </div>
                    ) : (
                        <p className="text-sm text-zinc-500">{t("history.emptySegments")}</p>
                    )}
                </div>
            )}
        </article>
    );
}
