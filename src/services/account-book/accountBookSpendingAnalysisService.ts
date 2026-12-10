import { apiClient } from "@/lib/apiClient";
import type { ResponseDto } from "@/types/common";
import type { SpendingAnalysisPeriod, SpendingAnalysisRequest, SpendingAnalysisResponse, SpendingAnalysisSnapshot, SpendingAnalysisHistoryPage, SpendingAnalysisJob } from "@/types/accountBookAnalysis";

export class SpendingAnalysisError extends Error {
    constructor(public readonly status: number) {
        super("Spending analysis request failed");
        this.name = "SpendingAnalysisError";
    }
}

export const accountBookSpendingAnalysisService = {
    /** 지정 가계부·기간의 현재 거래 요약을 읽는다. signal로 조회를 취소할 수 있고 HTTP 실패는 상태 오류로 전달한다. */
    async snapshot(accountBookId: number, period: SpendingAnalysisPeriod, signal?: AbortSignal): Promise<SpendingAnalysisSnapshot> {
        const params = new URLSearchParams({ periodType: period.periodType, year: String(period.year) });
        for (const key of ["month", "quarter", "half", "startDate", "endDate"] as const) {
            if (period[key] !== undefined) params.set(key, String(period[key]));
        }

        // 월·분기·반기·직접 입력 날짜 중 호출자가 보낸 필드만 추가해 기간 선택의 의미를 보존한다.
        const response = await apiClient(`/account-books/${accountBookId}/spending-analysis/snapshot?${params}`, { signal });
        if (!response.ok) throw new SpendingAnalysisError(response.status);
        return ((await response.json()) as ResponseDto<SpendingAnalysisSnapshot>).body;
    },

    /** 선택 가계부의 저장 이력을 10건 단위로 읽는다. page가 없으면 첫 페이지를 반환한다. */
    async history(accountBookId: number, page = 0): Promise<SpendingAnalysisHistoryPage> {
        const response = await apiClient(`/account-books/${accountBookId}/spending-analysis/history?page=${page}&size=10`);
        if (!response.ok) throw new SpendingAnalysisError(response.status);
        return ((await response.json()) as ResponseDto<SpendingAnalysisHistoryPage>).body;
    },

    /** 선택 가계부에서 하나의 저장 분석 상세를 읽는다. 분석 ID를 경로 구간으로 인코딩하고 signal을 조회에 넘긴다. */
    async saved(accountBookId: number, analysisId: string, signal?: AbortSignal): Promise<SpendingAnalysisResponse> {
        const response = await apiClient(`/account-books/${accountBookId}/spending-analysis/history/${encodeURIComponent(analysisId)}`, { signal });
        if (!response.ok) throw new SpendingAnalysisError(response.status);
        return ((await response.json()) as ResponseDto<SpendingAnalysisResponse>).body;
    },

    async enqueue(accountBookId: number, request: SpendingAnalysisRequest): Promise<SpendingAnalysisJob> {
        // 화면의 수명과 독립적으로 서버에 작업을 접수한다.
        return jobResponse(accountBookId, "", { method: "POST", body: JSON.stringify(request) });
    },

    async currentJob(accountBookId: number): Promise<SpendingAnalysisJob | null> {
        return jobResponse(accountBookId, "/current");
    },

    async job(accountBookId: number, jobId: number, signal?: AbortSignal): Promise<SpendingAnalysisJob> {
        return jobResponse(accountBookId, `/${jobId}`, { signal });
    },

    async cancelJob(accountBookId: number, jobId: number): Promise<SpendingAnalysisJob> {
        return jobResponse(accountBookId, `/${jobId}/cancel`, { method: "POST" });
    },
};

/** 요청 방식에 맞는 분석 작업 상태를 반환한다. 정상 HTTP 응답에서만 작업 body를 읽고 실패 상태는 호출자에게 전달한다. */
async function jobResponse<T extends SpendingAnalysisJob | null>(accountBookId: number, path: string, init?: RequestInit): Promise<T> {
    const response = await apiClient(`/account-books/${accountBookId}/spending-analysis/jobs${path}`, init);

    // HTTP 실패를 먼저 분리해 오류 응답의 body를 작업 상태로 읽지 않는다.
    if (!response.ok) throw new SpendingAnalysisError(response.status);
    return ((await response.json()) as ResponseDto<T>).body;
}
