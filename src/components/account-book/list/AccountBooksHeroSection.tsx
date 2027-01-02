"use client";

import { useState } from "react";
import { RequestList } from "@/components/notification/RequestList";
import { Surface } from "@/components/common/Surface";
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
    const nav = useTranslations("Navigation.panel");
    const [inbox, setInbox] = useState(false);

    return (
        <section className="flex flex-col gap-4">
            <ServiceHeading art="tc-money" title={t("title")} description={t("description")}>
                <GuideHelpLink topic="account-books" variant="text" />
                <button type="button" className="tc-btn" onClick={() => setInbox(true)}>{nav("invites")}</button>
                {inbox && (
                    <Surface title={nav("invites")} onDismiss={() => setInbox(false)}>
                        <RequestList kind="books" />
                    </Surface>
                )}
                <button
                    type="button"
                    onClick={onOpenCreateModal}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#876000] px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-[#714f00] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tc-service-accountBook)] dark:bg-[#f1cb7a] dark:text-[#10182b] dark:hover:bg-orange-200"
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
