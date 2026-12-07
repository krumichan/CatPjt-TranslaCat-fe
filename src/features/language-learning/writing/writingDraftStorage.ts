import type { DailyWritingType } from "@/types/language-learning/common";

const STORAGE_PREFIX = "translacat:language-learning:writing:draft";

export interface WritingDraftStorageState {
    dailySetId: number;
    learningDate: string;
    writingType: DailyWritingType;
    drafts: Record<number, string>;
    bulkEvaluationRequested: boolean;
    updatedAt: string;
}

function buildStorageKey(publicId: string, dailySetId: number): string {
    return `${STORAGE_PREFIX}:${encodeURIComponent(publicId)}:${dailySetId}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

// 저장된 객체에서 유효한 문항 ID와 문자열 답안만 복원한다. 이전 LL의 음수 ID도 허용한다.
function parseDrafts(value: unknown): Record<number, string> {
    if (!isRecord(value)) return {};

    const result: Record<number, string> = {};
    for (const [key, draft] of Object.entries(value)) {
        const itemId = Number(key);
        // 음수 LL 공개 ID도 보존하며 기존 Core 초안은 별도의 세트 키에 남긴다.
        if (!Number.isSafeInteger(itemId) || itemId === 0 || typeof draft !== "string") {
            continue;
        }
        result[itemId] = draft;
    }
    return result;
}

/** 현재 계정·문제 세트의 브라우저 초안을 읽는다. 저장소가 없거나 계약이 다른 데이터이면 null이다. */
export function loadWritingDraftState(
    publicId: string,
    dailySetId: number,
): WritingDraftStorageState | null {
    if (typeof window === "undefined") return null;

    try {
        const raw = window.localStorage.getItem(
            buildStorageKey(publicId, dailySetId),
        );
        if (!raw) return null;


        // 계정별 키로 읽은 저장 자료가 요청 세트와 일치하는지 확인한 뒤 문항별 초안을 공개 상태로 복원한다.
        const parsed: unknown = JSON.parse(raw);
        if (!isRecord(parsed)) return null;
        if (parsed.dailySetId !== dailySetId) return null;
        if (typeof parsed.learningDate !== "string") return null;
        if (
            parsed.writingType !== "TRANSLATION" &&
            parsed.writingType !== "GUIDED" &&
            parsed.writingType !== "FREE"
        ) {
            return null;
        }

        return {
            dailySetId,
            learningDate: parsed.learningDate,
            writingType: parsed.writingType,
            drafts: parseDrafts(parsed.drafts),
            bulkEvaluationRequested:
                parsed.bulkEvaluationRequested === true,
            updatedAt:
                typeof parsed.updatedAt === "string"
                    ? parsed.updatedAt
                    : new Date(0).toISOString(),
        };
    } catch (error) {
        console.warn("Failed to restore Daily Writing drafts.", error);
        return null;
    }
}

/** 현재 계정·세트의 초안에 저장 시각을 더해 브라우저에 저장한다. 비브라우저 환경이나 저장 실패는 호출자 동작을 막지 않는다. */
export function saveWritingDraftState(
    publicId: string,
    state: Omit<WritingDraftStorageState, "updatedAt">,
): void {
    if (typeof window === "undefined") return;

    try {
        const value: WritingDraftStorageState = {
            ...state,
            updatedAt: new Date().toISOString(),
        };
        // 스냅샷을 모두 채운 뒤 현재 세트의 키만 바꿔 다른 계정·세트의 초안은 보존한다.
        window.localStorage.setItem(
            buildStorageKey(publicId, state.dailySetId),
            JSON.stringify(value),
        );
    } catch (error) {
        console.warn("Failed to persist Daily Writing drafts.", error);
    }
}

export function clearWritingDraftState(
    publicId: string,
    dailySetId: number,
): void {
    if (typeof window === "undefined") return;

    try {
        window.localStorage.removeItem(buildStorageKey(publicId, dailySetId));
    } catch (error) {
        console.warn("Failed to clear Daily Writing drafts.", error);
    }
}
