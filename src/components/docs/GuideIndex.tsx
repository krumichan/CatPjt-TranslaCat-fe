"use client";

import { ChevronRight, Search } from "lucide-react";
import { useState } from "react";

const labels = {
    ko: ["기능 이름으로 검색", "검색 결과가 없습니다."],
    ja: ["機能名で検索", "一致するガイドはありません。"],
    en: ["Search by feature", "No guides found."],
};

type GuideItem = { title: string; description?: string; url: string };

/** 해당 언어로 공개된 가이드 목록만 검색하고 원래 문서 주소로 연결한다. */
export function GuideIndex({ locale, items }: { locale: keyof typeof labels; items: GuideItem[] }) {
    const [search, setSearch] = useState("");
    const [placeholder, empty] = labels[locale];
    const query = search.trim().toLocaleLowerCase(locale);
    const results = items.filter(({ title, description }) =>
        `${title} ${description ?? ""}`.toLocaleLowerCase(locale).includes(query),
    );

    return (
        <section className="tc-guide-index" aria-label={placeholder}>
            <label>
                <Search size={18} aria-hidden />
                <input type="search" value={search} placeholder={placeholder}
                    aria-label={placeholder} onChange={(event) => setSearch(event.target.value)} />
            </label>
            {results.map(({ url, title, description }) => (
                <a key={url} href={url}>
                    <span><strong>{title}</strong>{description && <small>{description}</small>}</span>
                    <ChevronRight size={18} aria-hidden />
                </a>
            ))}
            {!results.length && <p role="status">{empty}</p>}
        </section>
    );
}
