"use client";

import { useMemo, useState } from "react";

import { useQuery } from "@/hooks/useQuery";
import { languageLearningLevelService } from "@/services/language-learning/languageLearningLevelService";
import type { LevelTestSessionType } from "@/types/language-learning/common";

export type LevelTestHistoryFilter = "ALL" | LevelTestSessionType;

/** 測定履歴と表示フィルターを返す。再取得中は現在の履歴を保持し、失敗に備えてやり直し関数を公開する。 */
export function useLevelTestHistoryController() {
    const query = useQuery({
        keys: ["language-learning-level-history"] as const,
        fetcher: () => languageLearningLevelService.getHistory(),
        config: { revalidateOnMount: true },
    });

    // 全体を取得した後で表示対象だけを絞る。画面の絞り込みで履歴のキャッシュは変更しない。
    const [filter, setFilter] = useState<LevelTestHistoryFilter>("ALL");
    const items = useMemo(() => {
        const values = query.data ?? [];
        return filter === "ALL"
            ? values
            : values.filter((item) => item.sessionType === filter);
    }, [filter, query.data]);

    return {
        items,
        filter,
        setFilter,
        isLoading: query.isLoading,
        loadError: query.isError,
        reload: () => query.mutate((current) => current, true),
    };
}

/** 正の有限なセッション ID の履歴詳細だけを読み、待機・エラー・再取得の状態を返す。 */
export function useLevelTestHistoryDetailController(sessionId: number) {
    const query = useQuery({
        keys: ["language-learning-level-history-detail", sessionId] as const,
        fetcher: (_key, id) => languageLearningLevelService.getHistoryDetail(id),
        enabled: Number.isFinite(sessionId) && sessionId > 0,
        config: { revalidateOnMount: true },
    });

    return {
        detail: query.data ?? null,
        isLoading: query.isLoading,
        loadError: query.isError,
        reload: () => query.mutate((current) => current, true),
    };
}
