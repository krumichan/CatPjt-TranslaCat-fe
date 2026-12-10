"use client";

import { useQuery } from "@/hooks/useQuery";
import { languageLearningLevelService } from "@/services/language-learning/languageLearningLevelService";
import { languageLearningSettingService } from "@/services/language-learning/languageLearningSettingService";

/** 学習設定と測定状態を別々に読み、準備・エラー状態とキャッシュ更新関数を返す。reload は両方を再検証する。 */
export function useLanguageLearningEntryState() {
    const settingQuery = useQuery({
        keys: ["language-learning-setting"] as const,
        fetcher: () => languageLearningSettingService.get(),
        config: { revalidateOnMount: true },
    });

    // 測定状態は別キーで読み、測定の更新で設定キャッシュを書き換えない。
    const levelStatusQuery = useQuery({
        keys: ["language-learning-level-status"] as const,
        fetcher: () => languageLearningLevelService.getStatus(),
        config: { revalidateOnMount: true },
    });

    // 画面には共通の待機状態を返し、失敗はどちらを再試行するか判断できるよう分ける。
    return {
        setting: settingQuery.data ?? null,
        levelStatus: levelStatusQuery.data ?? null,
        isLoading: settingQuery.isLoading || levelStatusQuery.isLoading,
        settingError: settingQuery.isError,
        levelStatusError: levelStatusQuery.isError,
        reload: async () => {
            await Promise.all([
                settingQuery.mutate(undefined, true),
                levelStatusQuery.mutate(undefined, true),
            ]);
        },
        mutateSetting: settingQuery.mutate,
        mutateLevelStatus: levelStatusQuery.mutate,
    };
}

export type LanguageLearningEntryState = ReturnType<
    typeof useLanguageLearningEntryState
>;
