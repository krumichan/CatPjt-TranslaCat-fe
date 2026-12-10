"use client";

import { useQuery } from "@/hooks/useQuery";
import { languageLearningLevelService } from "@/services/language-learning/languageLearningLevelService";

/** 正の有限なセッション ID の現在の測定結果を読む。再取得している間は以前の値を保持し、未取得なら null を返す。 */
export function useLevelTestResultController(sessionId: number) {
    const resultQuery = useQuery({
        keys: ["language-learning-level-result", sessionId] as const,
        fetcher: (_key, id) => languageLearningLevelService.getResult(id),
        enabled: Number.isFinite(sessionId) && sessionId > 0,
        config: { revalidateOnMount: true },
    });

    return {
        result: resultQuery.data ?? null,
        isLoading: resultQuery.isLoading,
        loadError: resultQuery.isError,
        reload: () => resultQuery.mutate((current) => current, true),
    };
}
