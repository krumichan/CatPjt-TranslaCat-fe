"use client";

import { useState } from "react";

import { initialLearningEvidenceFilter } from "@/features/language-learning/history/evidenceQuery";
import { useQuery } from "@/hooks/useQuery";
import { learningEvidenceService } from "@/services/language-learning/learningEvidenceService";
import type { LearningEvidenceFilter } from "@/types/language-learning/historyEvidence";

/** 학습 근거의 조회 조건 초안, 현재 페이지와 탐색 함수를 반환한다. 조건을 확정할 때 커서를 초기화하고 오류는 재조회할 수 있다. */
export function useLearningEvidenceController() {
    const [filter, setFilter] = useState(initialLearningEvidenceFilter);
    const [draft, setDraft] = useState(filter);
    const [cursors, setCursors] = useState<(string | null)[]>([null]);
    const cursor = cursors[cursors.length - 1];

    // 확정된 필터와 커서를 둘 다 캐시 키에 넣어 서로 다른 조회나 페이지를 재사용하지 않는다.
    const query = useQuery({
        keys: ["language-learning-evidence", JSON.stringify(filter), cursor ?? ""] as const,
        fetcher: () => learningEvidenceService.getPage(filter, cursor),
        config: { revalidateOnMount: true, shouldRetryOnError: false },
    });

    function applyFilter() {
        // 필터 제출 시 이전 페이지 커서를 버린다. 새 문제 생성이나 저장 작업은 수행하지 않는다.
        setFilter({ ...draft });
        setCursors([null]);
    }

    function updateDraft<K extends keyof LearningEvidenceFilter>(key: K, value: LearningEvidenceFilter[K]) {
        setDraft((previous) => ({ ...previous, [key]: value }));
    }

    // 이전 페이지는 커서 스택으로 돌아가고, 다음 페이지는 서버에서 받은 커서가 있을 때만 이동한다.
    return {
        draft,
        page: query.data,
        isLoading: query.isLoading,
        error: query.isError,
        hasPrevious: cursors.length > 1,
        updateDraft,
        applyFilter,
        reload: () => query.mutate(undefined, true),
        previous: () => setCursors((previous) => previous.length > 1 ? previous.slice(0, -1) : previous),
        next: () => {
            if (query.data?.nextCursor) setCursors((previous) => [...previous, query.data!.nextCursor]);
        },
    };
}
