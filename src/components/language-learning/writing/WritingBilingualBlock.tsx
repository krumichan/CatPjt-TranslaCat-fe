"use client";

import type { BilingualMessage } from "@/types/language-learning/common";

/** 対になっている説明を原語、学習言語の順で表示する。渡された本文をそのまま使う。 */
export function WritingBilingualBlock({ item }: { item: BilingualMessage }) {
    return (
        <div className="rounded-xl bg-slate-50 px-4 py-3 dark:bg-white/5">
            <p className="text-sm font-bold leading-6 text-slate-800 dark:text-slate-100">
                {item.originText}
            </p>
            <p className="mt-1 text-sm leading-6 text-slate-500 dark:text-slate-400">
                {item.learningText}
            </p>
        </div>
    );
}
