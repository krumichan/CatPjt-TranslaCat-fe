"use client";

import { useCallback, useMemo, useState } from "react";

import { createIdempotencyKey } from "@/features/language-learning/listening/idempotency";
import { useQuery } from "@/hooks/useQuery";
import { useRouter } from "@/navigation";
import { ApiResponseError } from "@/services/common/responseParser";
import { learningHistoryService } from "@/services/language-learning/learningHistoryService";
import { listeningService } from "@/services/language-learning/listeningService";
import type {
    ListeningEvaluationReportReason,
    ListeningTaskType,
} from "@/types/language-learning/listening";

/** 指定セッションの公式評価進捗と、評価の再試行・練習開始・報告を返す。進行中の操作がある場合は新しい操作を受け付けない。 */
export function useListeningResultController(sessionId: number) {
    const router = useRouter();
    const [busyKey, setBusyKey] = useState<string | null>(null);
    const [errorCode, setErrorCode] = useState<string | null>(null);

    const resultQuery = useQuery({
        keys: ["listening-result", sessionId] as const,
        fetcher: (_key, id) => listeningService.getResult(id),
        config: {
            revalidateOnMount: true,
            shouldRetryOnError: false,
            refreshInterval: (data) =>
                data?.attempts.some((attempt) =>
                    attempt.tasks.some((task) =>
                        ["SUBMITTED", "EVALUATING"].includes(task.status),
                    ),
                )
                    ? 2_000
                    : 0,
        },
    });


    // 結果が更新されたときだけ既存の履歴 API から公開済みの原文を再取得する。
    const reviewState = resultQuery.data?.attempts
        .map((attempt) => [attempt.attemptId, attempt.status, attempt.answerRevealed].join(":")).join("|");
    const reviewQuery = useQuery({
        keys: reviewState ? ["listening-result-review", sessionId, reviewState] as const : null,
        fetcher: async (_key, id) => {
            const history = await learningHistoryService.getDetail(`LISTENING:${id}`);
            if (history.source !== "LISTENING" || history.detail.session.sessionId !== id) {
                throw new Error("Listening review does not match the requested session.");
            }
            return history.detail.attempts;
        },
        config: { revalidateOnMount: true, shouldRetryOnError: false },
    });
    const reviewByAttempt = useMemo(() => new Map(
        reviewQuery.data?.map((row) => [row.attempt.attemptId, row]),
    ), [reviewQuery.data]);

    // 練習回答を除いてから選択課題ごとの評価を集計し、公式結果の件数に混ぜない。
    const evaluationState = useMemo(() => {
        const result = resultQuery.data;
        const official = result?.attempts.filter((attempt) =>
            attempt.evaluationPurpose === "OFFICIAL"
        ) ?? [];
        const selectedTasks = (attempt: (typeof official)[number]) =>
            attempt.tasks.filter((task) => task.status !== "NOT_SELECTED");
        const fullyEvaluated = official.filter((attempt) => {
            const tasks = selectedTasks(attempt);
            return attempt.overallScore !== null
                && attempt.coverage >= 1
                && tasks.length > 0
                && tasks.every((task) => task.status === "EVALUATED");
        });
        const evaluating = official.filter((attempt) =>
            selectedTasks(attempt).some((task) => ["SUBMITTED", "EVALUATING"].includes(task.status))
        );
        const evaluatingIds = new Set(evaluating.map((attempt) => attempt.attemptId));
        const failed = official.filter((attempt) =>
            !evaluatingIds.has(attempt.attemptId)
            && selectedTasks(attempt).some((task) => task.status === "EVALUATION_FAILED")
        );
        const failedTaskCount = official.reduce(
            (count, attempt) => count + selectedTasks(attempt).filter((task) => task.status === "EVALUATION_FAILED").length,
            0,
        );

        return {
            officialCount: official.length,
            evaluatedItemCount: fullyEvaluated.length,
            failedItemCount: failed.length,
            failedTaskCount,
            evaluatingItemCount: evaluating.length,
            hasInFlightEvaluation: evaluating.length > 0,
        };
    }, [resultQuery.data]);

    // 失敗した課題を識別してから再試行し、操作中の表示を他の課題と区別する。
    const retryEvaluation = useCallback(async (attemptId: number, taskType: ListeningTaskType) => {
        const key = `retry-${attemptId}-${taskType}`;
        if (busyKey) return false;
        setBusyKey(key);
        setErrorCode(null);
        try {
            await listeningService.retryEvaluation(attemptId, {
                taskType,
                idempotencyKey: createIdempotencyKey("listening-retry"),
            });
            await resultQuery.mutate((current) => current, true);
            return true;
        } catch (error) {
            setErrorCode(error instanceof ApiResponseError ? error.errorCode : "UNKNOWN");
            return false;
        } finally {
            setBusyKey(null);
        }
    }, [busyKey, resultQuery]);

    const retryFailedEvaluations = useCallback(async () => {
        if (busyKey) return false;
        setBusyKey(`retry-all-${sessionId}`);
        setErrorCode(null);
        try {
            await listeningService.retryFailedEvaluations(sessionId);
            await resultQuery.mutate((current) => current, true);
            return true;
        } catch (error) {
            setErrorCode(error instanceof ApiResponseError ? error.errorCode : "UNKNOWN");
            return false;
        } finally {
            setBusyKey(null);
        }
    }, [busyKey, resultQuery, sessionId]);

    // 公式結果と別の練習を開始するため、対象問題と課題の選択をサーバーへ渡す。
    const startPractice = useCallback(async (itemId: number, selectedTaskTypes: ListeningTaskType[]) => {
        if (busyKey) return false;
        setBusyKey(`practice-${itemId}`);
        setErrorCode(null);
        try {
            await listeningService.createPractice(sessionId, itemId, {
                idempotencyKey: createIdempotencyKey("listening-practice"),
                selectedTaskTypes,
            });
            router.push(`/language-learning/listening/session/${sessionId}`);
            return true;
        } catch (error) {
            setErrorCode(error instanceof ApiResponseError ? error.errorCode : "UNKNOWN");
            return false;
        } finally {
            setBusyKey(null);
        }
    }, [busyKey, router, sessionId]);

    // 報告は評価の再実行とは別の公開操作で、実行中の他の操作が終わるまで待つ。
    const report = useCallback(async (
        taskResponseId: number,
        reasonCode: ListeningEvaluationReportReason,
        comment: string,
        consentToRetainAudio: boolean,
    ) => {
        if (busyKey) return false;
        setBusyKey(`report-${taskResponseId}`);
        setErrorCode(null);
        try {
            await listeningService.report(taskResponseId, {
                reasonCode,
                comment: comment.trim() || null,
                consentToRetainAudio,
                idempotencyKey: createIdempotencyKey("listening-report"),
            });
            return true;
        } catch (error) {
            setErrorCode(error instanceof ApiResponseError ? error.errorCode : "UNKNOWN");
            return false;
        } finally {
            setBusyKey(null);
        }
    }, [busyKey]);

    return {
        result: resultQuery.data ?? null,
        reviewByAttempt,
        reviewUnavailable: Boolean(reviewQuery.isError),
        reloadReview: () => reviewQuery.mutate(),
        isLoading: resultQuery.data == null && resultQuery.isLoading,
        loadError: resultQuery.isError,
        busyKey,
        errorCode,
        evaluationState,
        retryEvaluation,
        retryFailedEvaluations,
        startPractice,
        report,
        reload: () => resultQuery.mutate((current) => current, true),
    };
}

export type ListeningResultController = ReturnType<typeof useListeningResultController>;
