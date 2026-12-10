"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";

import { GuideHelpLink } from "@/components/common/GuideHelpLink";
import { CustomKeywordList } from "@/components/language-learning/settings/CustomKeywordList";
import { KeywordCreateForm } from "@/components/language-learning/settings/KeywordCreateForm";
import { SystemKeywordList } from "@/components/language-learning/settings/SystemKeywordList";
import type { LanguageLearningKeywordManager } from "@/hooks/language-learning/useLanguageLearningKeywordManager";
import type { KeywordType } from "@/types/language-learning/common";
import type { LanguageLearningKeyword } from "@/types/language-learning/keyword";

interface KeywordSettingsSectionProps {
    manager: LanguageLearningKeywordManager;
}

/**
 * 標準と利用者キーワードを表示し、追加・編集・無効化の入力を管理する。保存が成功した操作だけ入力や編集状態を解除する。
 */
export function KeywordSettingsSection({
    manager,
}: KeywordSettingsSectionProps) {
    const t = useTranslations("LanguageLearning.settings.keywords");
    const [text, setText] = useState("");
    const [type, setType] = useState<KeywordType>("TOPIC");
    const [parentKeywordId, setParentKeywordId] = useState<number | null>(null);
    const [editingId, setEditingId] = useState<number | null>(null);
    const [editText, setEditText] = useState("");
    const [editType, setEditType] = useState<KeywordType>("TOPIC");
    const [editParentKeywordId, setEditParentKeywordId] = useState<
        number | null
    >(null);

    // 親候補には有効なルートトピックだけを表示し、子トピックや無効な項目を選ばせない。
    const systemTopics = (manager.data?.systemKeywords ?? []).filter(
        (keyword) =>
            keyword.active &&
            keyword.type === "TOPIC" &&
            (keyword.parentKeywordId ?? null) === null,
    );

    const startEdit = (keyword: LanguageLearningKeyword) => {
        setEditingId(keyword.id);
        setEditText(keyword.text);
        setEditType(keyword.type);
        setEditParentKeywordId(keyword.parentKeywordId ?? null);
    };

    // 空入力を先に除外し、保存が成功するまで編集途中の文字列を保持する。
    const submitCreate = async () => {
        if (!text.trim()) return;

        const success = await manager.createCustom(
            text,
            type,
            parentKeywordId,
        );
        if (success) {
            setText("");
        }
    };

    // 既存の行の ID で更新を行い、成功した場合だけ編集表示を閉じる。
    const submitEdit = async (keyword: LanguageLearningKeyword) => {
        if (!editText.trim()) return;

        const success = await manager.updateCustom(keyword, {
            text: editText,
            type: editType,
            parentKeywordId: editParentKeywordId,
        });
        if (success) {
            setEditingId(null);
        }
    };

    const errorMessage =
        manager.actionErrorCode === "LANGUAGE_LEARNING_KEYWORD_DUPLICATED"
            ? t("duplicate")
            : manager.actionErrorCode
                ? t("actionFailed")
                : null;

    return (
        <section className="rounded-3xl border border-slate-200 bg-white/90 p-6 shadow-sm dark:border-white/10 dark:bg-slate-900/75">
            <div className="flex items-start justify-between gap-3">
                <h2 className="min-w-0 text-xl font-black text-slate-950 dark:text-white">
                    {t("title")}
                </h2>
                <GuideHelpLink topic="language-learning/keywords" className="shrink-0" />
            </div>
            <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">
                {t("description")}
            </p>
            <p className="mt-3 rounded-xl bg-blue-50 px-4 py-3 text-sm text-blue-800 dark:bg-blue-500/10 dark:text-blue-200">
                {t("nextDayNotice")}
            </p>

            <KeywordCreateForm
                text={text}
                type={type}
                parentKeywordId={parentKeywordId}
                systemTopics={systemTopics}
                isCreating={manager.isCreating}
                errorMessage={errorMessage}
                onTextChange={setText}
                onTypeChange={(value) => {
                    setType(value);
                    if (value === "TOPIC") setParentKeywordId(null);
                }}
                onParentKeywordChange={setParentKeywordId}
                onSubmit={() => void submitCreate()}
            />

            <div className="mt-6 grid gap-6 lg:grid-cols-2">
                <SystemKeywordList manager={manager} />
                <CustomKeywordList
                    manager={manager}
                    editingId={editingId}
                    editText={editText}
                    editType={editType}
                    editParentKeywordId={editParentKeywordId}
                    systemTopics={systemTopics}
                    onStartEdit={startEdit}
                    onCancelEdit={() => setEditingId(null)}
                    onEditTextChange={setEditText}
                    onEditTypeChange={(value) => {
                        setEditType(value);
                        if (value === "TOPIC") {
                            setEditParentKeywordId(null);
                        }
                    }}
                    onEditParentKeywordChange={setEditParentKeywordId}
                    onSave={(keyword) => void submitEdit(keyword)}
                />
            </div>

            {manager.loadError && (
                <div role="alert" className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-400/20 dark:bg-amber-400/10 dark:text-amber-100">
                    <p className="min-w-0 flex-1">{t("refreshFailed")}</p>
                    <button type="button" disabled={manager.busyKeywordId !== null || manager.isCreating} onClick={() => void manager.refresh()} className="min-h-11 shrink-0 font-bold underline disabled:opacity-50">{t("retry")}</button>
                </div>
            )}
        </section>
    );
}
