"use client";

import { useState, type FormEvent } from "react";
import RubyText from "@/components/common/RubyText";

interface SearchFormProps {
    title: string;
    placeholder: string;
    buttonText: string;
    defaultValue?: string;
    fullWidth?: boolean;
    onSearch: (query: string) => void;
}

/** 검색어 초안을 입력받고 목록과 너비를 맞춰야 하는 화면에 전체 폭을 제공한다. */
export default function SearchForm({
    title,
    placeholder,
    buttonText,
    defaultValue = "",
    fullWidth = false,
    onSearch,
}: SearchFormProps) {
    const [draft, setDraft] = useState({ defaultValue, query: defaultValue });
    const query = draft.defaultValue === defaultValue ? draft.query : defaultValue;
    if (draft.defaultValue !== defaultValue) setDraft({ defaultValue, query });

    // 주소에서 초기값이 바뀌면 다음 검색에도 현재 주소의 검색어를 사용한다.
    const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (query.trim()) {
            onSearch(query);
        }
    };

    return (
        <form role="search" onSubmit={handleSubmit} className="flex flex-col gap-4 items-center w-full">
            {title && (
                <h3 className="text-xl font-bold text-[#2D2D2D] dark:text-white transition-colors">
                    <RubyText content={title} />
                </h3>
            )}

            <div className={`flex w-full min-w-0 items-stretch gap-2 rounded-2xl border border-gray-200 bg-white/80 p-2 shadow-sm backdrop-blur-sm transition
                hover:shadow-md focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-500/20
                dark:border-white/20 dark:bg-white/10 dark:focus-within:border-blue-400 dark:focus-within:ring-blue-400/20 ${fullWidth ? "" : "max-w-xl"}`}>
                <input
                    type="text"
                    value={query}
                    onChange={e => setDraft({ defaultValue, query: e.target.value })}
                    placeholder={placeholder}
                    className="min-w-0 flex-1 bg-transparent px-2 py-2 text-[#2D2D2D] outline-none
                        placeholder-gray-400 dark:text-white dark:placeholder-gray-500"
                />
                <button
                    type="submit"
                    className="min-h-10 shrink-0 px-4 sm:px-6
                        bg-blue-600 dark:bg-blue-500
                        text-white rounded-xl font-bold
                        hover:bg-blue-500 dark:hover:bg-blue-400
                        active:scale-95 transition-all shadow-lg shadow-blue-500/20"
                >
                    {buttonText}
                </button>
            </div>
        </form>
    );
}