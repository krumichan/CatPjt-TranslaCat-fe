import { createElement, type ReactNode } from "react";
import { parseRuby, type RubyNode } from "@/features/common/ruby";

function renderRuby(nodes: RubyNode[]): ReactNode {
    return nodes.map((node, index) => typeof node === "string" ? node
        : createElement(node.tag, { key: index }, node.tag === "br" ? undefined : renderRuby(node.children)));
}

/** 제한된 루비 표기가 포함된 일본어 문장을 React 요소로 표시한다. */
export function JapaneseText({ content }: { content: string }) {
    // Sudachi가 만든 제한된 ruby 구조만 React 요소로 변환한다. 원문 HTML은 실행하지 않는다.
    return <span lang="ja" className="whitespace-pre-wrap wrap-break-word">{renderRuby(parseRuby(content))}</span>;
}
