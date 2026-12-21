import { apiClient } from "@/lib/apiClient";
import type { Episode, Mark } from "./model";

/** 로그인 세션이 바뀌었거나 실패한 응답은 현재 목록에 반영하지 않는다. */
async function request<T>(session: string, path: string, signal: AbortSignal, init?: RequestInit): Promise<T> {
    const response = await apiClient("/listening/" + path, {
        ...init, signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]), cache: "no-store",
    }, session);
    if (!response.ok) throw new Error("listening unavailable");

    // Core의 공통 응답에서 본문만 꺼낸다.
    const data = await response.json() as { body?: T };
    if (data.body == null) throw new Error("empty response");
    return data.body;
}

/** 공개 콘텐츠와 현재 계정의 표시를 한 세션에서 불러온다. */
export async function library(session: string, signal: AbortSignal) {
    const [episodes, marks] = await Promise.all([
        request<Episode[]>(session, "catalog", signal),
        request<Mark[]>(session, "marks", signal),
    ]);
    if (!Array.isArray(episodes) || !Array.isArray(marks)) throw new Error("invalid catalog");
    return { episodes, marks };
}

/** 표시의 최종 상태를 저장하거나 확인을 거친 전체 삭제 요청을 보낸다. */
export function save(session: string, signal: AbortSignal, change?: Mark & { enabled: boolean }) {
    return request<boolean>(session, "marks", signal, change
        ? { method: "PUT", body: JSON.stringify(change) }
        : { method: "DELETE" });
}
