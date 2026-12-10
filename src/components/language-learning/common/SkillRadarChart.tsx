"use client";

import { RadarScoreDot } from "@/components/language-learning/common/RadarScoreDot";
import type { SkillScores } from "@/types/language-learning/profile";
import { useTranslations } from "next-intl";
import type { DotItemDotProps } from "recharts";
import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer } from "recharts";

interface SkillRadarChartProps {
    scores: SkillScores;
    height?: number;
}

interface RadarMetricData {
    metric: string;
    score: number;
    actualScore: number | null;
}

/** 評価済みの学習スキルをレーダーグラフに表示する。欠測は図形の座標にだけ 0 を使い、読み上げと得点表示には出さない。 */
export function SkillRadarChart({
    scores,
    height = 280,
}: SkillRadarChartProps) {
    const t = useTranslations("LanguageLearning.metrics");
    const data: RadarMetricData[] = [
        {
            metric: t("MEANING"),
            score: scores.meaning ?? 0,
            actualScore: scores.meaning,
        },
        {
            metric: t("GRAMMAR"),
            score: scores.grammar ?? 0,
            actualScore: scores.grammar,
        },
        {
            metric: t("VOCABULARY"),
            score: scores.vocabulary ?? 0,
            actualScore: scores.vocabulary,
        },
        {
            metric: t("NATURALNESS"),
            score: scores.naturalness ?? 0,
            actualScore: scores.naturalness,
        },
        {
            metric: t("EXPRESSION"),
            score: scores.expression ?? 0,
            actualScore: scores.expression,
        },
    ];

    // 描画用の座標と実測を分けた後、読み上げの説明と点のラベルは実測から作る。
    const scoreSummary = data
        .filter(({ actualScore }) => actualScore !== null)
        .map(({ metric, actualScore }) => `${metric}: ${actualScore}`)
        .join(", ");

    const hasAnyScore = data.some(({ actualScore }) => actualScore !== null);

    const renderScoreDot = (dotProps: DotItemDotProps) => {
        const actualScore = data[dotProps.index ?? 0]?.actualScore ?? null;

        return (
            <RadarScoreDot
                {...dotProps}
                actualScore={actualScore}
            />
        );
    };

    return (
        <div
            style={{ height }}
            className="relative w-full"
            role="img"
            aria-label={`${t("radarAriaLabel")}. ${scoreSummary}`}
        >
            <div
                aria-hidden="true"
                className="pointer-events-none absolute right-2 top-1 z-10 rounded-full border border-slate-200/80 bg-white/80 px-2 py-0.5 text-[10px] font-semibold tabular-nums text-slate-500 shadow-sm backdrop-blur dark:border-white/10 dark:bg-slate-950/70 dark:text-slate-400"
            >
                0–100
            </div>

            <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={data} outerRadius="72%">
                    <PolarGrid />
                    <PolarAngleAxis
                        dataKey="metric"
                        tick={{ fontSize: 11 }}
                    />
                    <PolarRadiusAxis
                        domain={[0, 100]}
                        tickCount={6}
                        tick={false}
                        axisLine={false}
                    />
                    <Radar
                        name={t("score")}
                        dataKey="score"
                        fill="currentColor"
                        fillOpacity={hasAnyScore ? 0.18 : 0}
                        stroke="currentColor"
                        strokeOpacity={hasAnyScore ? 1 : 0}
                        className="text-blue-600 dark:text-blue-300"
                        dot={hasAnyScore ? renderScoreDot : false}
                        isAnimationActive={hasAnyScore}
                    />
                </RadarChart>
            </ResponsiveContainer>
        </div>
    );
}
