"use client";

import { PenLine } from "lucide-react";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Surface } from "@/components/common/Surface";

import { AdminLanguageLearningSettingsForm, NUMBER_FIELDS } from "@/components/language-learning/admin/AdminLanguageLearningSettingsForm";
import { useAdminLanguageLearningSettingForm } from "@/hooks/language-learning/useAdminLanguageLearningSettingForm";

/** 저장된 값만 요약하고 기존 편집창에서 검증과 저장을 처리한다. */
export function AdminLanguageLearningSettingsSmartForm() {
    const controller = useAdminLanguageLearningSettingForm();
    const saved = controller.persisted;
    // 저장 요청이 끝나기 전에는 어떤 닫기 동작도 편집창을 해제하지 않는다.
    const dismiss = () => {
        if (!controller.isSaving) setEditing(false);
    };
    const [editing, setEditing] = useState(false);
    const nav = useTranslations("Navigation.panel");
    const t = useTranslations("LanguageLearning.admin");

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
                    {NUMBER_FIELDS.map(({ key }) => (
                            <div key={key}>
                                <dt>{t(`fields.${key}.label`)}</dt>
                                <dd>{saved[key]}</dd>
                            </div>
                        ))}
                    {(["adaptiveWritingEnabled", "aiEvaluationEnabled", "levelTestQuestionPoolReplenishmentEnabled"] as const).map(key => (
                        <div key={key}>
                            <dt>{t(`fields.${key}.label`)}</dt>
                            <dd>{nav(saved[key] ? "active" : "inactive")}</dd>
                        </div>
                    ))}
                </dl>
            )}
            {editing && (
                <Surface title={t("title")} className="b-admin-edit" busy={controller.isSaving}
                    onDismiss={dismiss}>
                    <AdminLanguageLearningSettingsForm controller={controller} onDismiss={dismiss} />
                </Surface>
            )}
        </section>
    );
}
