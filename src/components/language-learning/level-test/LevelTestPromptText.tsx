"use client";

import { splitPromptEmphasis, stripPromptMarkup } from "@/features/language-learning/level-test/promptText";

import { Fragment, type ReactNode } from "react";

interface LevelTestPromptTextProps {
    text: string;
    emphasisText?: string | null;
    className?: string;
}

/**
 * 指定の強調箇所を前後の本文から分けて描画する。本文に該当箇所がなければ、強調なしの本文だけを返す。
 */
function renderStructuredEmphasis(text: string, emphasisText: string): ReactNode[] {
    const { before, target, after } = splitPromptEmphasis(text, emphasisText);

    // 一致しない場合に、入力に存在しない強調箇所を表示しない。
    if (target === null) return [before];

    return [
        <Fragment key="emphasis-before">{before}</Fragment>,
        <span
            key="emphasis-target"
            data-level-test-emphasis="true"
            className="rounded-sm bg-amber-100/80 px-0.5 underline decoration-2 underline-offset-4 dark:bg-amber-300/15"
        >
            {target}
        </span>,
        <Fragment key="emphasis-after">
            {after}
        </Fragment>,
    ];
}

function renderPromptText(text: string, emphasisText?: string | null): ReactNode[] {
    if (emphasisText?.trim()) {
        return renderStructuredEmphasis(text, emphasisText);
    }
    return [stripPromptMarkup(text)];
}

/** 問題の本文を描画する。指定の強調箇所があれば構造化表示にし、通常は本文から装飾マークアップを取り除く。 */
export function LevelTestPromptText({
    text,
    emphasisText,
    className,
}: LevelTestPromptTextProps) {
    return <p className={className}>{renderPromptText(text, emphasisText)}</p>;
}
