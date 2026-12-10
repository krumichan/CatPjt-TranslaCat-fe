import type { ReactNode } from "react";
import type { NovelSegment } from "@/types/novel/reader";

/** 검증된 루비 위치를 원문 문자열에 적용해 일본어 텍스트와 읽는 법을 렌더링한다. 루비가 없는 구간도 보존한다. */
export default function NovelSourceText({ segment }: { segment: NovelSegment }) {
    // 서비스 경계에서 offset/text를 검증한 ruby만 렌더링한다. 원문은 HTML로 해석하지 않는다.
    const content: ReactNode[] = [];
    let offset = 0;
    for (const token of segment.rubyTokens ?? []) {
        content.push(segment.plainJa.slice(offset, token.startOffset));
        content.push(<ruby key={token.startOffset}>{token.text}<rt>{token.reading}</rt></ruby>);
        offset = token.endOffset;
    }

    // 마지막 루비 뒤의 일반 텍스트를 포함해야 루비가 없는 줄도 원문 전체를 표시한다.
    content.push(segment.plainJa.slice(offset));
    return <span lang="ja">{content}</span>;
}
