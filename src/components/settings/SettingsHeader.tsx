import { useTranslations } from "next-intl";

import { GuideHelpLink } from "@/components/common/GuideHelpLink";

/** 設定トップの見出し、説明と共通ヘルプへのリンクを表示する。 */
export default function SettingsHeader() {
    const t = useTranslations("Settings");

    return (
        <section className="rounded-3xl border border-white/70 bg-white/90 p-6 shadow-xl shadow-orange-100/60 backdrop-blur dark:border-white/10 dark:bg-slate-950/70 dark:shadow-black/30 sm:p-8">
            <p className="mb-2 text-sm font-semibold uppercase tracking-[0.2em] text-orange-500">
                {t("eyebrow")}
            </p>
            <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-3xl font-black text-slate-900 dark:text-white sm:text-4xl">
                    {t("title")}
                </h1>
                <GuideHelpLink topic="settings" variant="text" />
            </div>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-500 dark:text-slate-300">
                {t("description")}
            </p>
        </section>
    );
}
