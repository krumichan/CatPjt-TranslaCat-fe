"use client";

import { useCallback, useMemo, useRef, useState } from "react";

import { shouldPollSpeakingEvaluation, shouldPollSpeakingSession } from "@/features/language-learning/speaking/evaluationState";
import { speakingReadAloudService } from "@/services/language-learning/speakingReadAloudService";
import { useQuery } from "@/hooks/useQuery";
import { speakingEvaluationService } from "@/services/language-learning/speakingEvaluationService";
import { speakingSessionService } from "@/services/language-learning/speakingSessionService";
import type { SpeakingEvaluation, SpeakingSessionDetail } from "@/types/language-learning/speaking";

/** 指定セッションの会話・音読評価を読み、保留中なら更新を続ける。失敗は全体と問題ごとに扱い、再試行の成否を返す。 */
export function useSpeakingEvaluationController(sessionId: number) {
    const [isRetrying, setIsRetrying] = useState(false);
    const [retryError, setRetryError] = useState(false);
    const [retryingProblems, setRetryingProblems] = useState<Set<number>>(new Set());
    const [problemRetryErrors, setProblemRetryErrors] = useState<Set<number>>(new Set());
    const problemRetryInFlight = useRef(new Set<number>());

    // Stable function identities keep unrelated renders from restarting SWR's polling timers.
    const sessionRefreshInterval = useCallback((data: SpeakingSessionDetail | undefined) =>
        shouldPollSpeakingSession(data) ? 3_000 : 0, []);

    const sessionQuery = useQuery({
        keys: ["speaking-evaluation-session", sessionId] as const,
        fetcher: (_key, id) => speakingSessionService.get(id),
        config: {
            revalidateOnMount: true,
            refreshInterval: sessionRefreshInterval,
        },
    });

    // 詳細の進行状態から、評価データがまだ返らない間も取得を続けるか判断する。
    const evaluationRefreshInterval = useCallback((data: SpeakingEvaluation | null | undefined) =>
        shouldPollSpeakingEvaluation(data, sessionQuery.data) ? 3_000 : 0, [sessionQuery.data]);
    const evaluationQuery = useQuery({
        keys: ["speaking-evaluation", sessionId] as const,
        fetcher: (_key, id) => speakingEvaluationService.get(id),
        config: {
            revalidateOnMount: true,
            refreshInterval: evaluationRefreshInterval,
            shouldRetryOnError: false,
        },
    });

    const isPending = useMemo(() => {
        const status =
            sessionQuery.data?.session.resultKind === "SESSION_COACHING"
                ? sessionQuery.data.session.resultStatus
                : evaluationQuery.data?.status ?? sessionQuery.data?.session.evaluationStatus;
        return status === "PENDING" || status === "EVALUATING" || status === "RUNNING";
    }, [
        evaluationQuery.data?.status,
        sessionQuery.data?.session.evaluationStatus,
        sessionQuery.data?.session.resultKind,
        sessionQuery.data?.session.resultStatus,
    ]);

    const refreshSession = sessionQuery.mutate;
    const refreshEvaluation = evaluationQuery.mutate;

    // 同じ問題の重複再試行を抑え、受理されたら結果の再取得に先立って保留表示を反映する。
    const retryProblem = useCallback(async (problemIndex: number) => {
        if (problemRetryInFlight.current.has(problemIndex)) return false;
        problemRetryInFlight.current.add(problemIndex);
        setRetryingProblems((previous) => new Set(previous).add(problemIndex));
        setProblemRetryErrors((previous) => {
            const next = new Set(previous);
            next.delete(problemIndex);
            return next;
        });
        try {
            const accepted = await speakingReadAloudService.retryProblem(sessionId, problemIndex);
            // Show the accepted persisted PENDING immediately, then reconcile with the server.
            await refreshSession((current) => current ? {
                ...current,
                readAloudProblemEvaluations: current.readAloudProblemEvaluations.map(
                    (item) => item.problemIndex === problemIndex ? accepted : item,
                ),
            } : current, false);
            await refreshSession(undefined, true);
            return true;
        } catch (error) {
            console.error("Failed to retry Read Aloud problem evaluation.", error);
            setProblemRetryErrors((previous) => new Set(previous).add(problemIndex));
            return false;
        } finally {
            problemRetryInFlight.current.delete(problemIndex);
            setRetryingProblems((previous) => {
                const next = new Set(previous);
                next.delete(problemIndex);
                return next;
            });
        }
    }, [refreshSession, sessionId]);

    const retry = useCallback(async () => {
        if (isRetrying) return false;
        setIsRetrying(true);
        setRetryError(false);
        try {
            await speakingEvaluationService.retry(sessionId);
            await Promise.all([
                refreshEvaluation(undefined, true),
                refreshSession(undefined, true),
            ]);
            return true;
        } catch (error) {
            console.error("Failed to retry speaking evaluation.", error);
            setRetryError(true);
            return false;
        } finally {
            setIsRetrying(false);
        }
    }, [refreshEvaluation, isRetrying, sessionId, refreshSession]);

    return {
        session: sessionQuery.data ?? null,
        evaluation: evaluationQuery.data ?? null,
        isLoading: sessionQuery.isLoading || evaluationQuery.isLoading,
        loadError: Boolean(sessionQuery.isError || evaluationQuery.isError),
        isPending,
        isRetrying,
        retryError,
        retryingProblems,
        problemRetryErrors,
        retryProblem,
        retry,
        reload: async () => {
            await Promise.all([
                refreshSession(undefined, true),
                refreshEvaluation(undefined, true),
            ]);
        },
    };
}

export type SpeakingEvaluationController = ReturnType<
    typeof useSpeakingEvaluationController
>;
