import type { Draft, Outcome } from "@/features/content/model";
import { planText, readProblem, readResult } from "@/features/content/model";
import { apiClient } from "@/lib/apiClient";

/** 전송은 사용자 조작당 한 번만 한다. 결과가 불명확하면 새 요청 키로 대체하지 않는다. */
export async function translate(draft: Draft, loginSessionId: string, signal: AbortSignal): Promise<Outcome> {
    const timeout = AbortSignal.timeout(40_000);
    try {
        const response = await apiClient("/content/translations", {
            method: "POST",
            headers: { "Idempotency-Key": crypto.randomUUID() },
            body: JSON.stringify(draft),
            signal: AbortSignal.any([signal, timeout]),
            cache: "no-store",
            redirect: "error",
        }, loginSessionId);

        // 파싱 오류, 누락 및 잘못된 범위는 화면에 반영하지 않는다.
        const value = await response.json().catch(() => null);
        if (response.status !== 200) {
            return readProblem(response.status, value?.code, response.headers.get("Retry-After"));
        }
        const result = readResult(value, planText(draft.text));
        return result ? { result } : { code: "INVALID_RESULT", blocked: true };
    } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError" && !signal.aborted) {
            return { code: "login", blocked: true };
        }
        return { code: timeout.aborted ? "DEADLINE_EXCEEDED" : "OUTCOME_UNKNOWN", blocked: true };
    }
}
