import type { LanguageLearningKeyword } from "@/types/language-learning/keyword";

function sortKeywords(keywords: LanguageLearningKeyword[]) {
    return [...keywords].sort(
        (left, right) =>
            (left.sortOrder ?? 0) - (right.sortOrder ?? 0) ||
            left.id - right.id,
    );
}

/** ソート済み一覧、最上位のトピック、および有効なトピックに属さない項目を返す。 */
export function groupSystemKeywords(input: LanguageLearningKeyword[]) {
    const keywords = sortKeywords(input);
    const topics = keywords.filter((keyword) =>
        keyword.type === "TOPIC" && (keyword.parentKeywordId ?? null) === null,
    );

    // 先に有効な親 ID を確定し、削除された親を参照する項目も未分類として表示する。
    const topicIds = new Set(topics.map((topic) => topic.id));
    const ungrouped = keywords.filter((keyword) =>
        !topicIds.has(keyword.id)
        && (!keyword.parentKeywordId || !topicIds.has(keyword.parentKeywordId)),
    );

    return { keywords, topics, ungrouped };
}
