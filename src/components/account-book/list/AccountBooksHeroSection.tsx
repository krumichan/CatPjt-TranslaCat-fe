import { ServiceHeading } from "@/components/service-select/ServiceHeading";
import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import AccountBookSearchPanel from "@/components/account-book/AccountBookSearchPanel";
import { GuideHelpLink } from "@/components/common/GuideHelpLink";

type AccountBooksHeroSectionProps = {
    searchKeyword: string;
    selectedCategory: string;
    categoryOptions: string[];
    totalAccountBookCount: number;
    onChangeSearchKeyword: (keyword: string) => void;
    onChangeCategory: (category: string) => void;
    onOpenCreateModal: () => void;
};

/** 家計簿一覧の案内と検索条件を表示し、検索・カテゴリ変更・新規作成を親へ渡す。 */
export default function AccountBooksHeroSection({
    searchKeyword,
    selectedCategory,
    categoryOptions,
    totalAccountBookCount,
    onChangeSearchKeyword,
    onChangeCategory,
    onOpenCreateModal,
}: AccountBooksHeroSectionProps) {
    const t = useTranslations("AccountBook");

    return (
        <section className="flex flex-col gap-4">
            <ServiceHeading art="tc-money" title={t("title")} description={t("description")}>
                <GuideHelpLink topic="account-books" variant="text" />
                <button
                    type="button"
                    onClick={onOpenCreateModal}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-indigo-700 px-4 text-sm font-semibold text-white hover:bg-indigo-800"
                >
                    <Plus className="h-4 w-4" />
                    {t("actions.create")}
                </button>
            </ServiceHeading>

            <AccountBookSearchPanel
                searchKeyword={searchKeyword}
                selectedCategory={selectedCategory}
                categoryOptions={categoryOptions}
                totalAccountBookCount={totalAccountBookCount}
                onChangeSearchKeyword={onChangeSearchKeyword}
                onChangeCategory={onChangeCategory}
            />
        </section>
    );
}
