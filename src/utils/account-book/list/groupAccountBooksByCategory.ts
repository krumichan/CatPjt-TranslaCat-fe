import { AccountBook, AccountBookCategoryGroup } from "@/types/accountBook";

/** 가계부를 카테고리별로 묶는다. 카테고리가 비었으면 기본 이름을 쓰고 그룹과 항목의 처음 등장 순서를 유지한다. */
export function groupAccountBooksByCategory(
    accountBooks: AccountBook[],
    fallbackCategoryName: string
): AccountBookCategoryGroup[] {
    const categoryMap = new Map<string, AccountBook[]>();

    accountBooks.forEach((accountBook) => {
        const categoryName = accountBook.category || fallbackCategoryName;
        const currentItems = categoryMap.get(categoryName) ?? [];

        categoryMap.set(categoryName, [...currentItems, accountBook]);
    });

    // 원본 순서대로 그룹을 만든 후 화면에서 사용할 표시명, 키와 목록을 함께 반환한다.
    return Array.from(categoryMap.entries()).map(([categoryName, items]) => ({
        id: categoryName,
        name: categoryName,
        accountBooks: items,
    }));
}

export function getAccountBookCategoryOptions(
    accountBooks: AccountBook[],
    fallbackCategoryName: string
): string[] {
    const categories = accountBooks.map(
        (accountBook) => accountBook.category || fallbackCategoryName
    );

    return Array.from(new Set(categories)).filter(Boolean);
}
