import type { LearningEvidenceFilter } from "@/types/language-learning/historyEvidence";

/** 조회 조건과 선택적 다음 페이지 커서를 쿼리 문자열로 반환한다. 사용자 식별은 서버의 인증 세션에 맡긴다. */
export function learningEvidenceQuery(filter: LearningEvidenceFilter, cursor: string | null): string {
    // owner는 인증 세션에서 결정한다. 화면의 조회 조건만 읽기 요청에 전달한다.
    const params = new URLSearchParams({ from: filter.from, to: filter.to, limit: "25" });
    if (filter.source !== "ALL") params.set("source", filter.source);
    if (filter.learningLanguage.trim()) params.set("learningLanguage", filter.learningLanguage.trim());
    if (filter.resultKind) params.set("resultKind", filter.resultKind);
    if (filter.policyVersion.trim()) params.set("policyVersion", filter.policyVersion.trim());

    // 필터를 먼저 확정한 뒤 같은 조회의 다음 페이지에만 커서를 전달한다.
    if (cursor) params.set("cursor", cursor);
    return params.toString();
}

/** 기준일을 포함한 최근 30일과 전체 출처를 기본 조회 조건으로 반환한다. 기준일을 변경하지 않는다. */
export function initialLearningEvidenceFilter(now = new Date()): LearningEvidenceFilter {
    // 조회 창의 기본값만 브라우저 날짜로 준비하며 과거 기록의 저장 날짜·시간대는 변경하지 않는다.
    const day = (value: Date) => [
        value.getFullYear(),
        String(value.getMonth() + 1).padStart(2, "0"),
        String(value.getDate()).padStart(2, "0")
    ].join("-");
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29);

    return {
        source: "ALL",
        learningLanguage: "",
        from: day(start),
        to: day(now),
        resultKind: "",
        policyVersion: ""
    };
}
