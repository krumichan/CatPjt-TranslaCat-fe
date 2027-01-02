"use client";

import { useState } from "react";
import { Choice } from "@/components/common/Choice";
import { ChevronLeft, ChevronRight, Plus, Search } from "lucide-react";
import { useTranslations } from "next-intl";

import { GuideHelpLink } from "@/components/common/GuideHelpLink";
import { SupportListRow } from "@/components/support/SupportListRow";
import { supportInput, supportPrimaryButton, supportSecondaryButton } from "@/components/support/supportStyles";
import type { SupportController } from "@/hooks/support/useSupportController";

/** 현재 고객지원 탭의 목록과 페이지 조작을 표시한다. 문의 검색·상태 필터를 이동 요청에 보존하고 생성 가능한 경우에만 작성 화면을 연다. */
export function SupportList({ controller }: { controller: SupportController }) {
    const t = useTranslations("Support");
    const nav = useTranslations("Navigation.panel");
    const [filter, setFilter] = useState("");
    const { tab, isAdmin, items, navigate, page, totalPages, status, search } = controller;

    // 공지는 공통 제목을 사용하고, 문의와 쪽지는 관리자 여부에 맞는 제목을 고른다.
    const titleKey = isAdmin && tab !== "notices" ? `${tab}.adminTitle` : `${tab}.title`;

    // 검색 결과가 비어 있는 경우와 아직 접수된 문의가 없는 경우를 구분한다.
    const emptyKey = tab === "inquiries" && (status || search)
        ? "inquiries.noResults"
        : tab === "inquiries" && isAdmin
            ? "inquiries.adminEmpty"
            : `${tab}.empty`;

    const matches = tab === "inquiries" ? items : items.filter((item) =>
        item.title.toLocaleLowerCase().includes(filter.trim().toLocaleLowerCase()),
    );

    return (
        <div>
            <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
                <div>
                    <div className="flex flex-wrap items-center gap-1">
                        <h2 className="text-xl font-bold text-slate-900 dark:text-white">{t(titleKey)}</h2>
                        <GuideHelpLink topic={`support/${tab}`} />
                    </div>
                    <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">{t(`${tab}.${isAdmin ? "adminDescription" : "description"}`)}</p>
                </div>

                {controller.canCreate && (
                    <button
                        type="button"
                        onClick={() => navigate(tab, { view: "new" })}
                        className={supportPrimaryButton}
                    >
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        {t(`${tab}.create`)}
                    </button>
                )}
            </div>

            {tab !== "inquiries" && (
                <label className="b-post-search">
                    <input type="search" placeholder={nav("filter")} aria-label={nav("filter")}
                        value={filter} onChange={event => setFilter(event.target.value)} />
                </label>
            )}
            {tab === "inquiries" && (
                <form
                    key={`${status ?? ""}:${search}`}
                    className="mb-5 grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:grid-cols-[auto_minmax(0,1fr)_auto]"
                    onSubmit={(event) => {
                        event.preventDefault();

                        // 검색 조건을 URL에 보존해 뒤로 가기로 같은 목록을 다시 연다.
                        const values = new FormData(event.currentTarget);

                        navigate(tab, {
                            status,
                            search: String(values.get("search") ?? "").trim()
                        });
                    }}
                >
                    <Choice
                        value={status ?? ""}
                        aria-label={t("inquiries.statusFilter")}
                        onChange={(event) => navigate(tab, { status: event.target.value, search })}
                        className={`${supportInput} col-span-2 sm:col-span-1 sm:w-auto!`}
                    >
                        <option value="">{t("status.ALL")}</option>
                        <option value="WAITING">{t("status.WAITING")}</option>
                        <option value="ANSWERED">{t("status.ANSWERED")}</option>
                        <option value="CLOSED">{t("status.CLOSED")}</option>
                    </Choice>

                    <input
                        name="search"
                        defaultValue={search}
                        maxLength={200}
                        aria-label={t("inquiries.search")}
                        placeholder={t("inquiries.search")}
                        className={supportInput}
                    />
                    <button type="submit" className={supportSecondaryButton} aria-label={t("search")}>
                        <Search className="h-4 w-4" aria-hidden="true" />
                    </button>
                </form>
            )}

            <div className="border-t border-slate-200 dark:border-white/10">
                {matches.length === 0 ? (
                    <p className="py-20 text-center text-sm leading-6 text-slate-500 dark:text-slate-400">{t(emptyKey)}</p>
                ) : matches.map((item) => (
                    <SupportListRow
                        key={item.id}
                        item={item}
                        isAdmin={isAdmin}
                        onOpen={() => navigate(tab, { id: item.id })}
                    />
                ))}
            </div>

            {totalPages > 1 && (
                <nav aria-label={t("pagination")} className="mt-7 flex items-center justify-center gap-4">
                    <button
                        type="button"
                        disabled={page === 0}
                        aria-label={t("previousPage")}
                        onClick={() => navigate(tab, { page: page - 1, status, search })}
                        className={supportSecondaryButton}
                    >
                        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <span className="text-sm text-slate-500">{t("pageCount", { current: page + 1, total: totalPages })}</span>
                    <button
                        type="button"
                        disabled={page + 1 >= totalPages}
                        aria-label={t("nextPage")}
                        onClick={() => navigate(tab, { page: page + 1, status, search })}
                        className={supportSecondaryButton}
                    >
                        <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                </nav>
            )}
        </div>
    );
}
