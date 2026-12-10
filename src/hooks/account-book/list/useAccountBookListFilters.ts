import { useState } from "react";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";

/** 入力欄用の現在値、取得用に 300ms 待った検索語、選択カテゴリを返す。 */
export function useAccountBookListFilters() {
    const [searchKeyword, setSearchKeyword] = useState("");
    const [selectedCategory, setSelectedCategory] = useState("");

    const debouncedSearchKeyword = useDebouncedValue(searchKeyword, 300);

    return {
        searchKeyword,
        debouncedSearchKeyword,
        selectedCategory,
        setSearchKeyword,
        setSelectedCategory,
    };
}
