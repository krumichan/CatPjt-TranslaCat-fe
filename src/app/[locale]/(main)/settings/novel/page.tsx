"use client";

import { useLocale, useTranslations } from "next-intl";
import SettingsSubPageHeader from "@/components/settings/SettingsSubPageHeader";
import { AppSelect } from "@/components/common/AppSelect";
import NovelTranslationLanguageSelect from "@/components/novel/NovelTranslationLanguageSelect";
import { novelUiText } from "@/features/novel/uiText";
import { novelVoice } from "@/features/novel/translationLanguage";
import { useNovelPreferences } from "@/hooks/novel/useNovelPreferences";

/** 현재 계정의 소설 번역 언어·정렬·낭독 보이스를 브라우저 설정에 저장한다. 저장값을 읽기 전에는 편집 입력을 표시하지 않는다. */
export default function NovelSettingsPage() {
    const locale = useLocale();
    const t = useTranslations("Settings");
    const preferences = useNovelPreferences();
    const labels = novelUiText(locale);
    const japanese = locale === "ja" || locale === "learning";


    // 설정 UI의 언어를 먼저 확정한다. 작품의 번역 대상이 바뀌어도 설정 안내는 현재 UI 언어로 유지한다.
    const description = japanese ? "小説の翻訳言語、一覧の表示順、読み上げの声を設定します。"
        : locale === "en" ? "Choose your translation language, list order, and narration voice."
        : "소설의 번역 언어, 목록 표시 순서, 낭독 보이스를 설정합니다.";

    return <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 pt-24 pb-10 sm:px-6 lg:px-8">
        <SettingsSubPageHeader eyebrow={t("eyebrow")} title={t("novel.title")} description={description} />
        {preferences.ready && <section aria-label={t("novel.title")}
            className="grid gap-5 rounded-3xl border border-slate-200 bg-white/90 p-6 shadow-sm sm:grid-cols-2 lg:grid-cols-3 dark:border-white/10 dark:bg-zinc-900/80">
            <NovelTranslationLanguageSelect
                locale={locale}
                value={preferences.targetLanguage}
                onChange={preferences.setTargetLanguage}
            />
            <label className="block">
                <span className="text-sm font-bold text-slate-700 dark:text-slate-200">{labels.order}</span>
                <AppSelect accent="orange" value={preferences.catalogOrder}
                    onChange={event => preferences.setCatalogOrder(event.target.value === "source" ? "source" : "arrival")}
                    className="mt-2 min-h-11">
                    <option value="arrival">{labels.arrivalOrder}</option>
                    <option value="source">{labels.sourceOrder}</option>
                </AppSelect>
            </label>
            <div>
                <label className="block">
                    <span className="text-sm font-bold text-slate-700 dark:text-slate-200">{japanese ? "読み上げの声" : locale === "en" ? "Narration voice" : "낭독 보이스"}</span>
                    <AppSelect accent="orange" aria-describedby="novel-voice-note" value={preferences.voice} onChange={event => preferences.setVoice(novelVoice(event.target.value))}
                        className="mt-2 min-h-11">
                        <option value="marin">Marin</option>
                        <option value="qwen-prepared-01">Qwen 1 (Fish 1)</option>
                        <option value="qwen-prepared-02">Qwen 2 (Fish 2)</option>
                    </AppSelect>
                </label>
                <p id="novel-voice-note" className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    {japanese ? "Qwenは日本語原文の音声を準備した話で再生できます。"
                        : locale === "en" ? "Qwen reads the Japanese original in episodes with prepared audio."
                        : "Qwen은 일본어 원문 음성이 준비된 회차에서 재생됩니다."}
                </p>
            </div>
        </section>}
    </main>;
}
