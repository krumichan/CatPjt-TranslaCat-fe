"use client";

import { useTranslations } from "next-intl";
import type { CuratedWritingReference } from "@/types/language-learning/curatedWriting";

/** 提出済みの問題に紐づく確認項目、複数の参考解答と補足を表示する。参考情報を開く条件は呼び出し元が確認する。 */
export function ParagraphWritingReference({ reference }: { reference: CuratedWritingReference }) {
    const t = useTranslations("ParagraphWriting");

    return (
        <section className="mt-4 space-y-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm dark:border-emerald-800 dark:bg-emerald-950/30" aria-label={t("reference")}>
            <h3 className="font-bold">{t("reference")}</h3>
            <p>{t("multipleAnswers")}</p>
            <ul className="list-disc pl-5">{reference.checklist.map((check, index) => <li key={index} className="whitespace-pre-wrap break-words">{check}</li>)}</ul>
            {reference.referenceAnswers.map((answer, index) => <p key={index} className="whitespace-pre-wrap break-words">{answer}</p>)}
            <p className="whitespace-pre-wrap break-words">{reference.alternativeNote}</p>
        </section>
    );
}
