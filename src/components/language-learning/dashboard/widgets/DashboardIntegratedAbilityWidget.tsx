"use client";

import { useTranslations } from "next-intl";

import { DisclosureContent } from "@/components/language-learning/common/DisclosureContent";
import { DisclosureToggleButton } from "@/components/language-learning/common/DisclosureToggleButton";
import type { DashboardIntegratedAbility } from "@/types/language-learning/dashboard";
import type { DisclosureControlProps } from "@/types/language-learning/disclosure";

/**
 * 総合スコア・信頼度と分野別指標を表示する。総合スコアが未算出なら空値の表示を使う。
 */
export function DashboardIntegratedAbilityWidget({
    data,
    disclosure,
}: {
    data: DashboardIntegratedAbility;
    disclosure: DisclosureControlProps;
}) {
    const t = useTranslations("LanguageLearning.dashboard");
    const contentId = "dashboard-integrated-ability-content";

    return (
        <section
            className="rounded-3xl border border-slate-200 bg-white p-3.5 shadow-sm sm:p-5 dark:border-white/10 dark:bg-slate-900"
            data-testid="dashboard-integrated-ability"
        >
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                    <p className="text-xs font-black uppercase tracking-wide text-blue-600 dark:text-blue-300">
                        {t("integrated.eyebrow")}
                    </p>
                    <h2 className="mt-1 text-base sm:text-xl font-black text-slate-900 dark:text-white">
                        {t("integrated.title")}
                    </h2>
                </div>
                <div className="flex items-center gap-2 sm:gap-3">
                    <div className="text-right">
                        <p className="text-2xl font-black tabular-nums sm:text-3xl text-slate-950 dark:text-white">
                            {data.overall === null ? "—" : Math.round(data.overall)}
                        </p>
                        <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                            {t("integrated.confidence", { value: data.confidence })}
                        </p>
                    </div>
                    <DisclosureToggleButton
                        {...disclosure}
                        controls={contentId}
                        compact
                    />
                </div>
            </div>

            <DisclosureContent id={contentId} isOpen={disclosure.isOpen}>
                <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
                    {t("integrated.measured", {
                        measured: data.measuredMetricCount,
                        total: data.totalMetricCount,
                    })}
                </p>

                <div className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(min(100%,7rem),1fr))] gap-2 sm:gap-3 xl:grid-cols-4">
                    {data.groups.map((group) => (
                        <div key={group.group} className="rounded-2xl bg-slate-50 p-3 dark:bg-white/5">
                            <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                                {t(`group.${group.group}`)}
                            </p>
                            <p className="mt-1 text-xl font-black tabular-nums text-slate-800 dark:text-slate-100">
                                {group.score === null ? "—" : Math.round(group.score)}
                            </p>
                            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                                {t("integrated.groupMeasured", { count: group.measuredMetricCount })}
                            </p>
                        </div>
                    ))}
                </div>

                <div className="mt-3 grid divide-y divide-slate-200 sm:grid-cols-2 sm:gap-x-5 sm:divide-y-0 lg:grid-cols-3 dark:divide-white/10">
                    {data.metrics.map((metric) => (
                        <div key={metric.metric} className="py-2 sm:border-t sm:border-slate-200 sm:dark:border-white/10">
                            <div className="flex items-center justify-between gap-3">
                                <p className="text-sm font-black text-slate-700 dark:text-slate-200">
                                    {t(`metric.${metric.metric}`)}
                                </p>
                                <span className="text-lg font-black text-slate-900 dark:text-white">
                                    {metric.score === null ? "—" : Math.round(metric.score)}
                                </span>
                            </div>
                            <p className="text-xs text-slate-600 dark:text-slate-300">
                                {metric.collectingData
                                    ? t("collectingData")
                                    : t("integrated.metricMeta", {
                                        count: metric.sampleCount,
                                        confidence: metric.confidence,
                                    })}
                            </p>
                        </div>
                    ))}
                </div>
            </DisclosureContent>
        </section>
    );
}
