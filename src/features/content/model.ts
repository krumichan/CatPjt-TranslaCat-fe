// 비공개 배포에서는 빌드 환경과 관계없이 메뉴와 직접 진입을 함께 닫아 둔다.
export const CONTENT_ENABLED = false;
export const CONTENT_PATH = "/content";
export const languages = ["ko", "ja", "en"] as const;
export const styles = ["natural", "literal", "business"] as const;

type Language = typeof languages[number];
type Detected = Language | "mul" | "und";
export type Draft = {
    sourceLanguage: Language | "auto";
    targetLanguage: Language;
    style: typeof styles[number];
    text: string;
};

type Span = { start: number; end: number };
const failures = [
    "TEMPORARILY_UNAVAILABLE", "DEADLINE_EXCEEDED", "OUTCOME_UNKNOWN",
    "UNSUPPORTED_LANGUAGE", "INVALID_RESULT",
] as const;
export type Failure = typeof failures[number];
type Segment = Span & { id: string } & (
    | { state: "failed"; error: Failure; translation: null }
    | { state: "translated" | "unchanged"; error: null; translation: string }
);
const warnings = ["ALREADY_TARGET", "MIXED_LANGUAGE", "LOW_CONFIDENCE"] as const;
type Warning = { code: typeof warnings[number]; segmentId: string | null };
export type Result = { segments: Segment[]; detectedLanguage: Detected | null; warnings: Warning[] };

const space = /[\p{White_Space}\u001c-\u001f]/u;
const url = /https?:\/\/[^\p{White_Space}\u001c-\u001f<>]+/giu;

/** 서버와 같은 LF 및 유니코드 스칼라 위치로 길이와 분할 한도를 계산한다. */
export function planText(raw: string) {
    const text = raw.replace(/\r\n?/g, "\n");
    const chars = Array.from(text);
    const spans: Span[] = [];
    let batches = 0;
    let count = 0;
    let size = 0;
    let offset = 0;
    const plan = { text, chars, spans };
    if (chars.length > 5000) return { ...plan, batches, error: "TEXT_LIMIT" as const };
    if (/[\uD800-\uDFFF]/u.test(text)) return { ...plan, batches, error: "INVALID_REQUEST" as const };

    // URL의 UTF-16 인덱스를 앞에서부터 한 번씩만 스칼라 위치로 변환한다.
    const links: Span[] = [];
    let cursor = 0;
    let position = 0;
    for (const match of text.matchAll(url)) {
        const start = position + Array.from(text.slice(cursor, match.index)).length;
        const length = Array.from(match[0]).length;
        if (length > 1000) return { ...plan, batches, error: "SEGMENT_LIMIT" as const };
        position = start + length;
        cursor = match.index + match[0].length;
        links.push({ start, end: position });
    }

    // 공백은 구간 사이에 남긴다. 링크가 경계에 걸리면 그 앞에서 끊는다.
    for (const line of text.split("\n")) {
        let start = offset;
        let end = offset + Array.from(line).length;
        offset = end + 1;
        while (end > start && space.test(chars[end - 1])) end--;
        while (start < end) {
            while (start < end && space.test(chars[start])) start++;
            if (start === end) break;
            let stop = Math.min(start + 1000, end);
            if (stop < end) {
                const link = links.find(item => item.start < stop && item.end > stop);
                if (link) stop = link.start;
                else if (!space.test(chars[stop])) {
                    let index = stop - 1;
                    while (index > start && !space.test(chars[index])) index--;
                    if (index > start) stop = index;
                }
            }
            while (stop > start && space.test(chars[stop - 1])) stop--;

            // 건수와 글자 수 중 먼저 찬 제한으로 묶음을 닫는다.
            if (!count || count === 16 || size + stop - start > 2000) {
                batches++;
                count = size = 0;
            }
            spans.push({ start, end: stop });
            count++;
            size += stop - start;
            start = stop;
        }
    }
    const overflow = spans.length > 128 || batches > 8;
    return { ...plan, batches, error: overflow ? "SEGMENT_LIMIT" as const : null };
}

type Plan = ReturnType<typeof planText>;

// 외부 응답은 표시와 복사 전에 현재 원문과 구간 단위로 대조한다.
function record(value: unknown): value is Record<string, unknown> {
    return !!value && typeof value === "object" && !Array.isArray(value);
}

/** 원문 판과 맞지 않는 부분 응답은 성공으로 표시하거나 재시도에 사용하지 않는다. */
export function readResult(value: unknown, plan: Plan): Result | null {
    if (!record(value) || !Array.isArray(value.segments) || !Array.isArray(value.warnings)
        || ![...languages, "und", "mul", null].some(x => x === value.detectedLanguage)
        || !plan.spans.length || plan.error || value.segments.length !== plan.spans.length) return null;

    let failed = 0;
    for (const [index, item] of value.segments.entries()) {
        const { start, end } = plan.spans[index];
        if (!record(item) || item.id !== "p" + String(index + 1).padStart(3, "0")
            || item.start !== start || item.end !== end) return null;
        if (item.state === "failed") {
            if (item.translation !== null || !failures.some(code => code === item.error)) return null;
            failed++;
        } else if ((item.state !== "translated" && item.state !== "unchanged")
            || item.error !== null || typeof item.translation !== "string"
            || !item.translation.trim() || /[\r\n]/.test(item.translation)
            || (item.state === "unchanged" && item.translation !== plan.chars.slice(start, end).join(""))) {
            return null;
        }
    }

    // 경고는 응답 내 구간이나 문서 전체만 가리킬 수 있다.
    const ids = new Set(value.segments.map(item => item.id));
    if (failed === plan.spans.length || value.status !== (failed ? "partial" : "complete")
        || !value.warnings.every(item => record(item) && warnings.some(code => code === item.code)
            && (item.segmentId === null || ids.has(item.segmentId)))) return null;
    return value as Result;
}

/** 단일 구간을 재번역한 결과에 원래 ID와 오프셋을 복구한다. */
export function mergeSegment(previous: Result, index: number, retry: Result): Result {
    const original = previous.segments[index];
    const next = retry.segments[0];
    if (original?.error !== "TEMPORARILY_UNAVAILABLE" || retry.segments.length !== 1
        || next.state === "failed") return previous;

    const { start, end, id } = original;
    const segments = previous.segments.map(item => item === original ? { ...next, start, end, id } : item);
    const retained = previous.warnings.filter(item => item.segmentId !== id);
    const added = retry.warnings.map(item => ({ ...item, segmentId: id }));
    return { ...previous, segments, warnings: [...retained, ...added] };
}

/** 복사할 본문에 경고나 실패한 원문이 섞이지 않도록 미완성 결과는 차단한다. */
export function fullTranslation(chars: string[], result: Result): string | null {
    let output = "";
    let cursor = 0;
    for (const segment of result.segments) {
        if (segment.state === "failed") return null;
        output += chars.slice(cursor, segment.start).join("") + segment.translation;
        cursor = segment.end;
    }
    return output + chars.slice(cursor).join("");
}

const quotas = ["BUSY", "RATE_LIMIT", "DAILY_LIMIT", "SERVICE_BUDGET_EXCEEDED"] as const;
type ProblemCode = Failure | typeof quotas[number] | "INVALID_REQUEST" | "login" | "forbidden"
    | "SAME_LANGUAGE" | "SEGMENT_LIMIT" | "TEXT_LIMIT";
type Problem = { code: ProblemCode; blocked: boolean; seconds?: number };
export type Outcome = { result: Result } | Problem;

/** 잘못된 게이트웨이 본문만 보고 이미 처리 중인 요청을 다시 보내지 않는다. */
export function readProblem(status: number, code: unknown, retry: string | null): Problem {
    if (status === 429) {
        const quota = quotas.find(item => item === code);
        const seconds = Number(retry);
        if (quota && retry && /^\d+$/.test(retry) && seconds > 0 && seconds <= 86400) {
            return { code: quota, blocked: false, seconds };
        }
    }
    if (status === 401) return { code: "login", blocked: false };
    if (status === 403) return { code: "forbidden", blocked: false };
    if (status === 504) return { code: "DEADLINE_EXCEEDED", blocked: true };
    if (status === 502) return { code: "INVALID_RESULT", blocked: true };
    if (status === 503 && code === "TEMPORARILY_UNAVAILABLE") {
        return { code, blocked: false };
    }
    if ([400, 413, 415, 422].includes(status)) {
        const errors = ["TEXT_LIMIT", "SEGMENT_LIMIT", "SAME_LANGUAGE", "UNSUPPORTED_LANGUAGE"] as const;
        return { code: errors.find(item => item === code) ?? "INVALID_REQUEST", blocked: false };
    }
    return { code: "OUTCOME_UNKNOWN", blocked: true };
}
