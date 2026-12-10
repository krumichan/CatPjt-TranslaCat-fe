import type { LanguageLearningKeyword } from "@/types/language-learning/keyword";

export function getKeywordPrimaryText(
    keyword: LanguageLearningKeyword,
): string {
    return keyword.displayName?.trim() || keyword.text;
}

/** 補助表示名を返す。空の名前または主表示名と同じ名前は null にする。 */
export function getKeywordSecondaryText(
    keyword: LanguageLearningKeyword,
): string | null {
    const primary = getKeywordPrimaryText(keyword);
    const secondary = keyword.secondaryDisplayName?.trim();

    if (!secondary || secondary === primary) return null;
    return secondary;
}

/** 選択欄用の名前を返す。異なる補助名があるときだけ、主表示名の後ろに加える。 */
export function getKeywordSelectText(
    keyword: LanguageLearningKeyword,
): string {
    const primary = getKeywordPrimaryText(keyword);
    const secondary = getKeywordSecondaryText(keyword);

    return secondary ? `${primary} / ${secondary}` : primary;
}
