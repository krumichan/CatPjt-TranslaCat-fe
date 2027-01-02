import { Choice } from "@/components/common/Choice";
import { Search, WalletCards } from "lucide-react";
import { useTranslations } from "next-intl";

type AccountBookSearchPanelProps = {
    searchKeyword: string;
    selectedCategory: string;
    categoryOptions: string[];
    totalAccountBookCount: number;
    onChangeSearchKeyword: (value: string) => void;
    onChangeCategory: (value: string) => void;
};

/** 현재 검색어·분류와 장부 개수를 표시한다. 값이 바뀌면 상위 화면에 전달해 목록 필터를 적용하게 한다. */
export default function AccountBookSearchPanel({
    searchKeyword,
    selectedCategory,
    categoryOptions,
    totalAccountBookCount,
    onChangeSearchKeyword,
    onChangeCategory,
}: AccountBookSearchPanelProps) {
    const t = useTranslations("AccountBook.search");

    return (
        <div className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,220px)_auto] md:items-center">
            <div className="relative min-w-0">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                    value={searchKeyword}
                    onChange={(event) =>
                        onChangeSearchKeyword(event.target.value)
                    }
                    placeholder={t("placeholder")}
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 py-3 pl-10 pr-4 text-sm text-gray-800 outline-none transition placeholder:text-slate-400 focus:border-orange-400 focus:bg-white focus:ring-2 focus:ring-orange-200 dark:border-white/10 dark:bg-black/30 dark:text-white dark:placeholder:text-gray-400 dark:focus:bg-black/40 dark:focus:ring-orange-500/20"
                />
            </div>

            <Choice
                value={selectedCategory}
                onChange={(event) => onChangeCategory(event.target.value)}
                className="
                    min-w-0 max-w-full w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-sm text-gray-800
                    outline-none transition
                    focus:border-orange-400 focus:bg-white focus:ring-2 focus:ring-orange-200
                    dark:border-white/10 dark:dark:bg-black/30 dark:text-white
                    dark:focus:dark:bg-black/30 dark:focus:ring-orange-500/20
                    dark:scheme-dark
                    [&>option]:bg-white [&>option]:text-gray-800
                    dark:[&>option]:bg-zinc-900 dark:[&>option]:text-white
                "
            >
                <option value="">{t("allCategories")}</option>
                {categoryOptions.map((category) => (
                    <option key={category} value={category}>
                        {category}
                    </option>
                ))}
            </Choice>

            <div className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-50 px-4 py-3 text-sm font-semibold text-orange-600 dark:bg-orange-500/10 dark:text-orange-300">
                <WalletCards className="h-4 w-4" />
                {t("total", { count: totalAccountBookCount })}
            </div>
        </div>
    );
}
