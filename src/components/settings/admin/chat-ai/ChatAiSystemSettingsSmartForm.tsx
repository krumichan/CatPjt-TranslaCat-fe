"use client";

import { PenLine } from "lucide-react";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Surface } from "@/components/common/Surface";

import { ChatAiSystemSettingsForm } from "@/components/settings/admin/chat-ai/ChatAiSystemSettingsForm";
import { useChatAiSystemSettingsForm } from "@/components/settings/admin/chat-ai/useChatAiSystemSettingsForm";

export function ChatAiSystemSettingsSmartForm() {
    const controller = useChatAiSystemSettingsForm();

    const [editing, setEditing] = useState(false);
    const nav = useTranslations("Navigation.panel");
    const t = useTranslations("Settings.chatAiPage");

    // 편집창을 닫아도 기존 조회 결과와 저장 상태는 상위 컨트롤러에 남는다.
    return (
        <section className="tc-panel b-edit-summary">
            <div>
                <h2>{t("title")}</h2>
                <p>{t("description")}</p>
            </div>
            <button
                type="button"
                aria-label={nav("editSettings")}
                title={nav("editSettings")}
                aria-haspopup="dialog"
                className="tc-mini b-edit-action"
                onClick={() => setEditing(true)}
            >
                <PenLine size={17} aria-hidden="true" />
            </button>
            {editing && (
                <Surface title={t("title")} className="b-admin-edit" busy={controller.isSaving}
                    onDismiss={() => { if (!controller.isSaving) setEditing(false); }}>
                    <ChatAiSystemSettingsForm controller={controller} />
                </Surface>
            )}
        </section>
    );
}
