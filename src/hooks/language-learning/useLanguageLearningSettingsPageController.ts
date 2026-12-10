"use client";

import { useLanguageLearningEntryState } from "@/hooks/language-learning/useLanguageLearningEntryState";
import { useLanguageLearningKeywordManager } from "@/hooks/language-learning/useLanguageLearningKeywordManager";
import { useLanguageLearningUserSettingForm } from "@/hooks/language-learning/useLanguageLearningUserSettingForm";

/** 学習設定画面に共通の開始状態、設定フォーム、キーワード管理を渡す。設定が保存されたら開始状態のキャッシュにも反映する。 */
export function useLanguageLearningSettingsPageController() {
    const entry = useLanguageLearningEntryState();
    const keywordManager = useLanguageLearningKeywordManager();

    // 最初に共通の設定を読み、保存済みの応答だけを呼び出し元と共有する。
    const settingForm = useLanguageLearningUserSettingForm({
        setting: entry.setting,
        onUpdated: async (setting) => {
            await entry.mutateSetting(setting, false);
        },
    });

    return {
        entry,
        settingForm,
        keywordManager,
    };
}

export type LanguageLearningSettingsPageController = ReturnType<
    typeof useLanguageLearningSettingsPageController
>;
