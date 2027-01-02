"use client";

import { PenLine } from "lucide-react";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Surface } from "@/components/common/Surface";

import { ChatAiSystemSettingsForm } from "@/components/settings/admin/chat-ai/ChatAiSystemSettingsForm";
import { useChatAiSystemSettingsForm } from "@/components/settings/admin/chat-ai/useChatAiSystemSettingsForm";

/** 저장된 값만 요약하고 기존 편집창에서 검증과 저장을 처리한다. */
export function ChatAiSystemSettingsSmartForm() {
    const controller = useChatAiSystemSettingsForm();

    const saved = controller.persisted;
    // 저장 요청이 끝나기 전에는 어떤 닫기 동작도 편집창을 해제하지 않는다.
    const dismiss = () => {
        if (!controller.isSaving) setEditing(false);
    };
    const [editing, setEditing] = useState(false);
    const nav = useTranslations("Navigation.panel");
    const t = useTranslations("Settings.chatAiPage");

    // 편집창을 닫아도 기존 조회 결과와 저장 상태는 상위 컨트롤러에 남는다.
    return (
        <section className="tc-panel b-edit-summary b-settings-list">
            <div>
                <h2>{t("title")}</h2>
                {!saved && <p>{t("description")}</p>}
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
            {saved && (
                <dl className="b-setting-values">
                    {controller.fields.map(({ key, labelKey }) => (
                            <div key={key}>
                                <dt>{t(`fields.${labelKey}.label`)}</dt>
                                <dd>{saved[key]}</dd>
                            </div>
                        ))}
                    <div>
                        <dt>{t("fields.responseDelayEnabled.label")}</dt>
                        <dd>{nav(saved.responseDelayEnabled ? "active" : "inactive")}</dd>
                    </div>
                    <div><dt>{t("fields.revivalStart.label")}</dt><dd>{saved.revivalAllowedStartTime}</dd></div>
                    <div><dt>{t("fields.revivalEnd.label")}</dt><dd>{saved.revivalAllowedEndTime}</dd></div>
                </dl>
            )}
            {editing && (
                <Surface title={t("title")} className="b-admin-edit" busy={controller.isSaving}
                    onDismiss={dismiss}>
                    <ChatAiSystemSettingsForm controller={controller} onDismiss={dismiss} />
                </Surface>
            )}
        </section>
    );
}
