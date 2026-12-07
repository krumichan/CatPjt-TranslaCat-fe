"use client";

import { DailyWritingSmartPage } from "@/components/language-learning/writing/DailyWritingSmartPage";
import type { PreparedWritingSelection } from "@/hooks/language-learning/useDailyWritingPageController";
import { ConfiguredWritingPage } from "./ConfiguredWritingPage";

/** 保存済み自動出題を該当する日次セットで開く。 */
export function LanguageLearningWritingPage({ prepared }: { prepared?: PreparedWritingSelection }) {
    if (prepared) return <DailyWritingSmartPage prepared={prepared} key={`${prepared.date}:${prepared.type}`} />;
    return process.env.NEXT_PUBLIC_WRITING_CURATED_QA === "true"
        ? <ConfiguredWritingPage />
        : <DailyWritingSmartPage />;
}
