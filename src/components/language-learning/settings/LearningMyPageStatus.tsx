"use client";

import { useSession } from "next-auth/react";
import { useTranslations } from "next-intl";

import { useLanguageOptions } from "@/hooks/useLanguageOptions";
import { useQuery } from "@/hooks/useQuery";
import { autoPracticeService } from "@/services/language-learning/autoPracticeService";
import type { LevelTestStatus } from "@/types/language-learning/level";
import type { LanguageLearningUserSetting } from "@/types/language-learning/setting";

/** 保存済みの学習言語・測定結果・現在の言語ペアの有効な計画を表示する。 */
export function LearningMyPageStatus({
    setting, level, levelUnavailable,
}: {
    setting: LanguageLearningUserSetting;
    level: LevelTestStatus | null;
    levelUnavailable: boolean;
}) {
    const t = useTranslations("LanguageLearning.settings.myPage");
    const band = useTranslations("LanguageLearning.levelTest.band");
    const { data: session } = useSession();
    const owner = session?.user?.publicId;
    const languages = useLanguageOptions([setting.learningLanguage ?? ""]);
    const workspace = useQuery({
        keys: owner ? ["auto-practice-workspace", owner] as const : null,
        fetcher: autoPracticeService.workspace,
        config: { revalidateOnMount: true, shouldRetryOnError: false },
    });

    // 予定時刻は保存された日次の時刻。問題の準備完了や次回の自動生成を保証しない。
    const activePlan = workspace.data?.plans.find((plan) =>
        plan.enabled &&
        plan.originLanguage === setting.originLanguage &&
        plan.learningLanguage === setting.learningLanguage,
    );
    const language = languages.find((option) => option.code === setting.learningLanguage)?.label;
    const items = [
        { label: t("learningLanguage"), value: language ?? t("languageMissing") },
        { label: t("currentLevel"), value: level?.proficiencyBand
            ? band(level.proficiencyBand) : t(levelUnavailable ? "unavailable" : "levelMissing") },
        { label: t("studyTime"), value: activePlan?.studyTime
            ?? t(workspace.isError ? "unavailable" : workspace.data ? "noActivePlan" : "checking"),
        detail: activePlan && workspace.data ? workspace.data.timezone : undefined },
    ];

    return (
        <section aria-labelledby="current-learning-status" data-testid="learning-my-page-status"
            className="rounded-2xl border border-blue-200 bg-blue-50 p-5 dark:border-blue-400/20 dark:bg-slate-900 sm:p-6">
            <h2 id="current-learning-status" className="font-black text-slate-950 dark:text-white">{t("status")}</h2>
            <dl className="mt-3 grid gap-2 sm:grid-cols-3">
                {items.map(({ label, value, detail }) => (
                    <div key={label} className="min-w-0 rounded-xl bg-white/80 px-3 py-2 dark:bg-slate-950/65">
                        <dt className="text-xs font-semibold text-slate-600 dark:text-slate-300">{label}</dt>
                        <dd className="mt-1 break-words text-sm font-bold text-slate-950 dark:text-white">
                            {value}
                            {detail && <span className="ml-1 text-xs font-medium text-slate-600 dark:text-slate-400"> {detail}</span>}
                        </dd>
                    </div>
                ))}
            </dl>
        </section>
    );
}
