"use client";

import { useSession } from "next-auth/react";
import { useTranslations } from "next-intl";

import SettingsSubPageHeader from "@/components/settings/SettingsSubPageHeader";
import { AdminLanguageLearningSettingsSmartForm } from "@/components/language-learning/admin/AdminLanguageLearningSettingsSmartForm";
import { AutoPracticeLimitsForm } from "@/components/language-learning/admin/AutoPracticeLimitsForm";

/**
 * ログイン状態の確認後、管理者に学習ポリシーと自動練習上限のフォームを表示する。その他の利用者にはアクセス不可を案内する。
 */
export function AdminLanguageLearningSettingsPage() {
    const t = useTranslations("LanguageLearning.admin");
    const { data: session, status } = useSession();

    if (status === "loading") {
        return <div className="mx-auto w-full max-w-6xl px-4 pb-10 pt-24 text-sm text-slate-500 sm:px-6 lg:px-8">{t("loading")}</div>;
    }

    // セッション確定後に権限を判断し、管理者フォームの取得が先に始まらないようにする。
    if (session?.user?.role !== "ADMIN") {
        return <div className="mx-auto w-full max-w-6xl px-4 pb-10 pt-24 text-sm font-bold text-rose-600 sm:px-6 lg:px-8">{t("forbidden")}</div>;
    }

    return (
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 pb-10 pt-24 sm:px-6 lg:px-8">
            <SettingsSubPageHeader eyebrow={t("eyebrow")} title={t("title")} description={t("description")} />
            <AdminLanguageLearningSettingsSmartForm />
            <AutoPracticeLimitsForm />
        </div>
    );
}
