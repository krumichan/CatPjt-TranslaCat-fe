"use client";

import type { NovelTargetLanguage } from "@/features/novel/translationLanguage";
import { AppSelect } from "@/components/common/AppSelect";
import { novelUiText } from "@/features/novel/uiText";

/** 개인 설정에서 지원하는 번역 언어를 선택한다. */
export default function NovelTranslationLanguageSelect({ locale, value, onChange }: {
    locale: string;
    value: NovelTargetLanguage;
    onChange: (value: NovelTargetLanguage) => void;
}) {
    const labels = novelUiText(locale);
    return <label className="block">
        <span className="text-sm font-bold text-slate-700 dark:text-slate-200">{labels.translationLanguage}</span>
        <AppSelect accent="orange" aria-label={labels.translationLanguage} value={value}
            onChange={event => onChange(event.target.value === "en" ? "en" : "ko")}
            className="mt-2 min-h-11">
            <option value="ko">{labels.korean}</option>
            <option value="en">{labels.english}</option>
        </AppSelect>
    </label>;
}
