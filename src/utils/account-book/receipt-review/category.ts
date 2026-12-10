import type { ReceiptCategorySource, ReceiptCategoryOption } from "@/types/accountBook";
import type { ReceiptReviewItem } from "./types";

export const RECEIPT_DIRECT_CATEGORY = "__DIRECT_INPUT__";

export const CATEGORY_SOURCE_PRIORITY: Record<ReceiptCategorySource, number> = {
    EXISTING: 0,
    DEFAULT: 1,
    NEW: 2,
    FALLBACK: 3,
    USER: 4,
};

/**
 * 기존 장부, 추천 결과, 검토 중인 항목의 분류를 선택 목록으로 모은다.
 * 공백과 대소문자를 정리해 중복을 식별하고 같은 이름이면 우선순위가 높은 출처를 보존한다.
 */
export function buildReceiptCategoryOptions(
    existingNames: string[],
    suggested: ReceiptCategoryOption[] = [],
    items: ReceiptReviewItem[] = []
): ReceiptCategoryOption[] {
    const options = new Map<string, ReceiptCategoryOption>();

    // 후보를 먼저 검사해 화면의 모든 출처에서 같은 이름 규칙을 적용한다.
    const add = (name: string, source: ReceiptCategorySource) => {
        const clean = name.trim();
        if (!clean || clean.length > 50 || /[\u0000-\u001f\u007f]/.test(clean))
            return;
        const key = clean.toLocaleLowerCase();
        const previous = options.get(key);
        if (!previous || CATEGORY_SOURCE_PRIORITY[source] < CATEGORY_SOURCE_PRIORITY[previous.source])
            options.set(key, { name: clean, source });
    };

    // 기존 장부를 먼저 등록한 순서를 보존하며 추천과 현재 초안에서 새 후보를 보탠다.
    existingNames.forEach((name) => add(name, "EXISTING"));
    suggested.forEach((option) => add(option.name, option.source));
    items.forEach((item) => add(item.categoryName, item.categorySource));
    return [...options.values()];
}

/**
 * 목록에서 분류를 고르거나 직접 입력 모드로 바꾼 초안을 반환한다.
 * 분류를 바꾼 뒤에는 사용자가 다시 확인하도록 기존 확인 리비전을 지운다.
 */
export function editReceiptCategorySelection(item: ReceiptReviewItem, value: string, source: ReceiptCategorySource = "USER"): ReceiptReviewItem {
    if (value === RECEIPT_DIRECT_CATEGORY) {
        return {
            ...item,
            categorySelection: value,
            categoryName: item.directCategoryName,
            reviewedRevision: null
        };
    }

    return {
        ...item,
        categorySelection: value,
        categoryName: value,
        directCategoryName: "",
        categorySource: source,
        categoryReason: source === "USER" ? "USER_EDITED" : item.categoryReason,
        reviewedRevision: null,
    };
}

/**
 * 직접 입력한 분류를 사용자 출처로 기록하고 새 확인을 요구한다.
 */
export function editReceiptDirectCategory(item: ReceiptReviewItem, value: string): ReceiptReviewItem {
    return {
        ...item,
        categorySelection: RECEIPT_DIRECT_CATEGORY,
        directCategoryName: value,
        categoryName: value,
        categorySource: "USER",
        categoryReason: "USER_EDITED",
        reviewedRevision: null,
    };
}
