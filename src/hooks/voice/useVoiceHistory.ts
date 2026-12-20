"use client";

import { useCallback, useMemo, useRef, useState } from "react";

import { useQuery } from "@/hooks/useQuery";
import { voiceSessionService } from "@/services/voice/voiceSessionService";
import type {
    VoiceSegmentResponse,
    VoiceSessionResponse,
} from "@/types/voice";

const HISTORY_PAGE_SIZE = 20;
const SEGMENT_PAGE_SIZE = 100;

/** 音声翻訳の保存履歴と選択セッションの発話を読み、追加読み込みと履歴の操作を返す。発話の結果はセッション ID ごとに保持する。 */
export function useVoiceHistory() {
    const [extraItems, setExtraItems] = useState<VoiceSessionResponse[]>([]);
    const [extraNextCursor, setExtraNextCursor] = useState<string | null | undefined>(
        undefined,
    );
    const [segmentsBySession, setSegmentsBySession] = useState<
        Record<string, VoiceSegmentResponse[]>
    >({});
    const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
    const [segmentCursors, setSegmentCursors] = useState<Record<string, number | null>>({});
    const segmentRequest = useRef(0);
    const [loadingSessionId, setLoadingSessionId] = useState<string | null>(null);
    const [actionSessionId, setActionSessionId] = useState<string | null>(null);
    const [actionError, setActionError] = useState(false);

    const historyQuery = useQuery({
        keys: ["voice-session-history"] as const,
        fetcher: () => voiceSessionService.listHistory(null, HISTORY_PAGE_SIZE),
        config: { revalidateOnMount: true },
    });

    // 初回取得と追加ページを合わせ、重複 ID は最初の項目を残す。
    const items = useMemo(() => {
        const base = historyQuery.data?.items ?? [];
        const seen = new Set<string>();
        return [...base, ...extraItems].filter((item) => {
            if (seen.has(item.id)) return false;

            seen.add(item.id);
            return true;
        });
    }, [extraItems, historyQuery.data?.items]);

    const nextCursor =
        extraNextCursor !== undefined
            ? extraNextCursor
            : historyQuery.data?.nextCursor ?? null;

    const reload = useCallback(async () => {
        setExtraItems([]);
        setExtraNextCursor(undefined);
        await historyQuery.mutate(undefined, true);
    }, [historyQuery]);

    const loadMore = useCallback(async () => {
        if (!nextCursor) return false;

        try {
            const page = await voiceSessionService.listHistory(
                nextCursor,
                HISTORY_PAGE_SIZE,
            );
            setExtraItems((current) => [...current, ...page.items]);
            setExtraNextCursor(page.nextCursor);
            return true;
        } catch (error) {
            console.error("Failed to load more Voice history.", error);
            return false;
        }
    }, [nextCursor]);

    // 発話を1ページずつ取得する。読み込み中に別の履歴を開いた場合、古い応答で選択状態を上書きしない。
    const loadSegments = useCallback(async (sessionId: string, cursor: number | null) => {
        const revision = ++segmentRequest.current;
        setLoadingSessionId(sessionId);
        setActionError(false);
        try {
            // サーバーの次ページは現在より大きい発話 ID から始まる。停止したカーソルはエラーとして扱う。
            const page = await voiceSessionService.listSegments(sessionId, cursor, SEGMENT_PAGE_SIZE);
            if (segmentRequest.current !== revision) return;
            if (page.nextCursor !== null && (!page.items.length || page.nextCursor <= (cursor ?? 0))) {
                throw new Error("Voice segment cursor did not advance.");
            }

            // 再試行で更新した既存の訳文は残し、最後のページまで追加読み込みを許可する。
            setSegmentsBySession((current) => ({
                ...current,
                [sessionId]: cursor === null ? page.items : [...(current[sessionId] ?? []), ...page.items],
            }));
            setSegmentCursors((current) => ({ ...current, [sessionId]: page.nextCursor }));
        } catch {
            if (segmentRequest.current === revision) setActionError(true);
        } finally {
            if (segmentRequest.current === revision) setLoadingSessionId(null);
        }
    }, []);

    const toggleSession = useCallback(
        async (sessionId: string) => {
            // 読み込み済みの履歴を開く場合も、前の未完了リクエストは無効にする。
            segmentRequest.current += 1;
            setLoadingSessionId(null);
            setActionError(false);
            if (selectedSessionId === sessionId) {
                setSelectedSessionId(null);
                return;
            }

            setSelectedSessionId(sessionId);
            if (!segmentsBySession[sessionId]) {
                await loadSegments(sessionId, null);
            }
        },
        [loadSegments, segmentsBySession, selectedSessionId],
    );

    // 選択中のセッションに続きがある場合のみ、同じカーソルで次のページを要求する。
    const loadMoreSegments = useCallback(async () => {
        if (!selectedSessionId || loadingSessionId) return;
        const cursor = segmentCursors[selectedSessionId];
        if (cursor != null) await loadSegments(selectedSessionId, cursor);
    }, [loadSegments, loadingSessionId, segmentCursors, selectedSessionId]);

    const renameSession = useCallback(
        async (sessionId: string, title: string) => {
            setActionSessionId(sessionId);
            setActionError(false);
            try {
                await voiceSessionService.update(sessionId, {
                    title: title.trim() || null,
                });
                await reload();
                return true;
            } catch (error) {
                console.error("Failed to rename Voice session.", error);
                setActionError(true);
                return false;
            } finally {
                setActionSessionId(null);
            }
        },
        [reload],
    );

    const deleteSession = useCallback(
        async (sessionId: string) => {
            setActionSessionId(sessionId);
            setActionError(false);
            try {
                await voiceSessionService.delete(sessionId);
                // 削除済み発話の遅い応答をキャッシュに戻さない。
                if (loadingSessionId === sessionId) {
                    segmentRequest.current += 1;
                    setLoadingSessionId(null);
                }
                setSegmentCursors((current) => {
                    const next = { ...current };
                    delete next[sessionId];
                    return next;
                });
                setSelectedSessionId((current) =>
                    current === sessionId ? null : current,
                );
                setSegmentsBySession((current) => {
                    const next = { ...current };
                    delete next[sessionId];
                    return next;
                });
                await reload();
                return true;
            } catch (error) {
                console.error("Failed to delete Voice session.", error);
                setActionError(true);
                return false;
            } finally {
                setActionSessionId(null);
            }
        },
        [loadingSessionId, reload],
    );

    const retryTranslation = useCallback(
        async (sessionId: string, segmentId: number) => {
            setActionSessionId(sessionId);
            setActionError(false);
            try {
                const response = await voiceSessionService.retryTranslation(
                    sessionId,
                    segmentId,
                );
                setSegmentsBySession((current) => ({
                    ...current,
                    [sessionId]: (current[sessionId] ?? []).map((segment) =>
                        segment.id === segmentId ? response.segment : segment,
                    ),
                }));
                return true;
            } catch (error) {
                console.error("Failed to retry Voice translation.", error);
                setActionError(true);
                return false;
            } finally {
                setActionSessionId(null);
            }
        },
        [],
    );

    return {
        items,
        nextCursor,
        selectedSessionId,
        selectedSegments: selectedSessionId
            ? segmentsBySession[selectedSessionId] ?? []
            : [],
        isLoading: historyQuery.isLoading,
        loadError: Boolean(historyQuery.isError),
        loadingSessionId,
        actionSessionId,
        actionError,
        hasMore: Boolean(nextCursor),
        hasMoreSegments: selectedSessionId !== null && segmentCursors[selectedSessionId] != null,
        loadMoreSegments,
        reload,
        loadMore,
        toggleSession,
        renameSession,
        deleteSession,
        retryTranslation,
    };
}

export type VoiceHistoryController = ReturnType<typeof useVoiceHistory>;
