import { apiClient } from "@/lib/apiClient";

import type { AreaResponse, Batch, Usage } from "./areaAi";

const base = "/screen-translation";

// 계정 교체와 세션 종료 후 이전 사용자의 요청을 보내지 않는다. 응답 오류 본문은 표시하지 않는다.
async function call<T>(session: string, signal: AbortSignal, request?: Batch["request"]): Promise<T> {
    if (!session) throw Error("errorSession");
    const response = await apiClient(base + (request ? "/translations" : "/usage"), {
        method: request ? "POST" : "GET",
        body: request ? JSON.stringify(request) : undefined,
        signal: AbortSignal.any([signal, AbortSignal.timeout(16_000)]),
        cache: "no-store", redirect: "error", referrerPolicy: "no-referrer",
    }, session);

    // 실패 시 자동 재전송하지 않는다. 서버가 접수한 요청은 사용량 조회로 별도 확인한다.
    const data = await response.json().catch(() => null);
    if (response.status === 401) throw Error("errorSession");
    if (response.status === 403) throw Error("aiDisabled");
    if (response.status === 429) throw Error(data?.body?.errorCode === "MONTHLY_LIMIT" ? "aiLimit" : "aiRate");
    if (!response.ok || !data?.body) throw Error("aiError");
    return data.body;
}

/** 조회에는 원문을 포함하지 않는다. */
export function areaUsage(session: string, signal: AbortSignal) {
    return call<Usage>(session, signal);
}

/** 선택된 원문의 공개 계약만 보내고 화면·외부 문맥·로그인 정보는 본문에서 제외한다. */
export function translateArea(session: string, signal: AbortSignal, request: Batch["request"]) {
    return call<AreaResponse>(session, signal, request);
}
