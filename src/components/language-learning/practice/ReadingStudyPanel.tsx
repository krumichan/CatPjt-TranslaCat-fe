"use client";

import { Fragment, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";

import { useQuery } from "@/hooks/useQuery";
import { apiClient } from "@/lib/apiClient";
import { getApiErrorCode, parseResponseBody } from "@/services/common/responseParser";

interface ReadingToken {
    startOffset: number;
    surface: string;
    reading: string;
}

interface StudyView {
    learningLanguage: string;
    explanationLanguage: string;
    furiganaUsed: boolean;
    answered: boolean;
    translationAvailable: boolean;
    paragraphs: { source: string; translation: string }[] | null;
}

interface ReadingStudyPanelProps {
    setId: number;
    questionId: number;
    passage: string;
    answered: boolean;
    answer?: string | null;
}

/** 指定された原文の範囲に一致する読みだけを HTML の ruby にする。 */
function rubyText(text: string, tokens: ReadingToken[] | undefined): ReactNode {
    if (!tokens?.length) return text;
    const parts: ReactNode[] = [];
    let cursor = 0;
    for (const token of tokens) {
        if (!Number.isInteger(token.startOffset) || token.startOffset < cursor ||
            !token.surface || !token.reading || !text.startsWith(token.surface, token.startOffset)) return text;
        parts.push(text.slice(cursor, token.startOffset));
        parts.push(
            <ruby key={token.startOffset}>{token.surface}<rp>(</rp><rt>{token.reading}</rt><rp>)</rp></ruby>,
        );
        cursor = token.startOffset + token.surface.length;
    }
    return [...parts, text.slice(cursor)];
}

/** 既存の辞書サービスで原文ごとの読みをまとめて取得する。 */
async function getReadings(texts: string[]): Promise<ReadingToken[][]> {
    const response = await apiClient("/text-readings/japanese", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ texts }),
    });
    const tokens = await parseResponseBody<ReadingToken[][]>(response, "JapaneseReading");
    if (!Array.isArray(tokens) || tokens.length !== texts.length || !tokens.every(Array.isArray)) throw new Error("Reading count mismatch.");
    return tokens;
}

/** 学習中の補助と、提出後の原文・逐段訳を同じ所有済みの問題に結び付けて表示する。 */
export function ReadingStudyPanel({ setId, questionId, passage, answered, answer }: ReadingStudyPanelProps) {
    const t = useTranslations("LanguageLearning.reading.study");
    const path = `/language-learning/practice/sets/${setId}/questions/${questionId}/study`;
    const [activeReadings, setActiveReadings] = useState<ReadingToken[][] | null>(null);
    const [showHelp, setShowHelp] = useState(false);
    const [busy, setBusy] = useState<"readings" | "translation" | null>(null);
    const [error, setError] = useState<"readingFailed" | "translationFailed" | "translationPending" | null>(null);

    const study = useQuery({
        keys: ["reading-study", setId, questionId, answered] as const,
        fetcher: async () => parseResponseBody<StudyView>(
            await apiClient(path, { method: "GET" }), "ReadingStudy",
        ),
        config: { shouldRetryOnError: false },
    });
    const paragraphs = passage.split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean);
    const isJapanese = study.data?.learningLanguage === "ja";
    const reviewTexts = [...paragraphs, ...(answer ? [answer] : [])];
    const review = useQuery({
        keys: isJapanese && answered ? ["reading-review-ruby", setId, questionId, ...reviewTexts] : null,
        fetcher: () => getReadings(reviewTexts),
        config: { shouldRetryOnError: false },
    });
    const readings = answered ? review.data : showHelp ? activeReadings : null;
    const translations = study.data?.paragraphs;

    /** 読みを取得できた場合だけ、表示前に採点用の補助記録を保存する。 */
    async function toggleReadings() {
        if (busy) return;
        setError(null);
        if (showHelp) {
            setShowHelp(false);
            return;
        }
        if (activeReadings) {
            setShowHelp(true);
            return;
        }

        setBusy("readings");
        try {
            const tokens = await getReadings(paragraphs);
            if (!tokens.some((group) => group.length > 0)) throw new Error("No readings returned.");
            const updated = await parseResponseBody<StudyView>(await apiClient(`${path}/furigana`, {
                method: "POST",
            }), "ReadingFurigana");
            await study.mutate(updated, false);
            setActiveReadings(tokens);
            setShowHelp(true);
        } catch {
            setError("readingFailed");
        } finally {
            setBusy(null);
        }
    }

    /** 既存文の翻訳は明示操作で準備し、保存済み応答を表示する。 */
    async function prepareTranslation() {
        if (busy) return;
        setBusy("translation");
        setError(null);
        try {
            const updated = await parseResponseBody<StudyView>(await apiClient(`${path}/translations`, {
                method: "POST",
            }), "ReadingTranslation");
            await study.mutate(updated, false);
        } catch (failure) {
            setError(getApiErrorCode(failure) === "READING_TRANSLATION_PENDING" ? "translationPending" : "translationFailed");
        } finally {
            setBusy(null);
        }
    }

    return (
        <section className="mb-5 space-y-3 rounded-2xl bg-slate-50 p-4 text-slate-700 dark:bg-white/5 dark:text-slate-200 sm:p-5"
            aria-label={t("passage")}>
            {!answered && isJapanese && (
                <div className="flex flex-wrap items-center gap-3">
                    <button type="button" aria-pressed={showHelp} onClick={() => void toggleReadings()}
                        disabled={busy !== null} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold dark:border-slate-600">
                        {t(showHelp ? "hideFurigana" : "showFurigana")}
                    </button>
                    <span className="text-xs text-slate-500 dark:text-slate-400">{t("furiganaPenalty")}</span>
                </div>
            )}
            {paragraphs.map((part, index) => (
                <Fragment key={index}>
                    <p className="whitespace-pre-wrap leading-8">{rubyText(part, readings?.[index])}</p>
                    {answered && study.data?.learningLanguage !== study.data?.explanationLanguage && translations?.[index]?.source === part && (
                        <p className="border-l-2 border-blue-300 pl-3 text-sm leading-7 text-slate-500 dark:text-slate-300">
                            {translations[index].translation}
                        </p>
                    )}
                </Fragment>
            ))}
            {answered && isJapanese && answer && (
                <div className="border-t border-slate-200 pt-2 text-sm dark:border-white/10">
                    <span className="font-semibold">{t("answer")} </span>
                    {rubyText(answer, readings?.[paragraphs.length])}
                </div>
            )}
            {answered && study.data?.translationAvailable && !translations &&
                study.data.learningLanguage !== study.data.explanationLanguage && (
                    <button type="button" className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold dark:border-slate-600"
                        disabled={busy !== null} onClick={() => void prepareTranslation()}>
                        {t(busy === "translation" ? "translating" : "translate")}
                    </button>
                )}
            {error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{t(error)}</p>}
        </section>
    );
}
