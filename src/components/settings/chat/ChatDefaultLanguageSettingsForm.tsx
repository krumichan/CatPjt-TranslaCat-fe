import { Save } from "lucide-react";
import { useTranslations } from "next-intl";

import ChatLanguageSelectField from "@/components/settings/chat/ChatLanguageSelectField";
import ChatLanguageVisibilityOptions from "@/components/settings/chat/ChatLanguageVisibilityOptions";
import { useChatDefaultLanguageSettings } from "@/hooks/chat/useChatDefaultLanguageSettings";
import { useChatLanguageSettingsForm } from "@/hooks/chat/useChatLanguageSettingsForm";
import type { ChatDefaultLanguageSettings } from "@/types/chat";

type ChatDefaultLanguageSettingsFormProps = {
    settings: ChatDefaultLanguageSettings;
    isSaving: boolean;
    onCancel?: () => void;
    onSave: ReturnType<typeof useChatDefaultLanguageSettings>["saveSettings"];
};

export default function ChatDefaultLanguageSettingsForm({
    settings,
    isSaving,
    onCancel,
    onSave,
}: ChatDefaultLanguageSettingsFormProps) {
    const nav = useTranslations("Navigation.panel");
    const t = useTranslations("Settings.chatPage.defaultLanguage");
    const {
        form,
        setOriginalLanguageCode,
        setTranslationLanguageCode,
        setShowOriginal,
        setShowTranslation,
        handleSubmit,
    } = useChatLanguageSettingsForm({
        settings,
        onSave,
    });

    return (
        <div className="space-y-5">
            <div className="grid gap-4">
                <ChatLanguageSelectField
                    label={t("originalLanguage")}
                    value={form.originalLanguageCode}
                    onChange={setOriginalLanguageCode}
                />

                <ChatLanguageSelectField
                    label={t("translationLanguage")}
                    value={form.translationLanguageCode}
                    onChange={setTranslationLanguageCode}
                />
            </div>

            <ChatLanguageVisibilityOptions
                showOriginal={form.showOriginal}
                showTranslation={form.showTranslation}
                showOriginalLabel={t("showOriginal")}
                showTranslationLabel={t("showTranslation")}
                onShowOriginalChange={setShowOriginal}
                onShowTranslationChange={setShowTranslation}
            />

            <div className="tc-dialog-actions">
                {onCancel && (
                    <button type="button" className="tc-btn" onClick={onCancel} disabled={isSaving}>
                        {nav("abort")}
                    </button>
                )}
                <button
                    type="button"
                    onClick={() => void handleSubmit()}
                    disabled={isSaving}
                    className="tc-btn tc-fill"
                >
                    <Save size={19} aria-hidden="true" />
                    {isSaving ? t("saving") : t("save")}
                </button>
            </div>
        </div>
    );
}
