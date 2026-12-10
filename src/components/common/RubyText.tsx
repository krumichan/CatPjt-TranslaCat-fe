"use client";

import { createElement, type ReactNode } from "react";
import { useLocale } from "next-intl";
import { parseRuby, type RubyNode } from "@/features/common/ruby";

function renderRuby(nodes: RubyNode[]): ReactNode {
    return nodes.map((node, index) => typeof node === "string" ? node
        : createElement(node.tag, { key: index }, node.tag === "br" ? undefined : renderRuby(node.children)));
}

/** 현재 언어에 따라 입력의 루비 표기를 표시한다. 학습 모드에서는 첫 구분자 앞을 일본어로 해석하고, 뒤 설명은 한국어 텍스트로 표시한다. */
export default function RubyText({ content, className = "" }: { content: string; className?: string }) {
    const locale = useLocale();

    // 비어 있는 값은 파싱하기 전에 건너뛰고, 목록의 본문 높이는 자리표시자로 유지한다.
    if (!content?.trim()) return <span className={`block min-h-[1.5em] ${className}`} aria-hidden="true" />;

    // 기존 learning 계약은 표시 경계에서만 해석하고 원문 HTML은 실행하지 않는다.
    const separator = locale === "learning" ? content.indexOf("||") : -1;
    if (separator >= 0) {
        return <span className={`flex flex-col gap-1.5 w-full wrap-break-word ${className}`}>
            <span lang="ja" className="whitespace-pre-wrap">{renderRuby(parseRuby(content.slice(0, separator)))}</span>
            <span lang="ko" className="text-[0.85em] text-gray-500 dark:text-zinc-400 border-t pt-1 break-keep">{content.slice(separator + 2)}</span>
        </span>;
    }
    return <span className={`${className} whitespace-pre-wrap ${locale === "ko" ? "break-keep" : "wrap-break-word"}`} lang={locale}>
        {locale === "ja" || locale === "learning" ? renderRuby(parseRuby(content)) : content}
    </span>;
}
