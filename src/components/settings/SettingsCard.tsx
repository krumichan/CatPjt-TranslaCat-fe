import { Link } from "@/navigation";
import { ChevronRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { SCREEN_SETTINGS } from "@/features/screen-translation/model";
import { SettingCard } from "@/components/settings/settingCards";

type SettingsCardProps = {
    card: SettingCard;
};

/** 설정 항목의 도움말과 현재 언어의 이동 경로를 함께 표시한다. */
export default function SettingsCard({ card }: SettingsCardProps) {
    const t = useTranslations("Settings");

    const locale = useLocale();
    const Icon = card.icon;
    const isEnabled = card.enabled ?? false;

    const content = (
        <article
            className={`group flex h-full items-stretch justify-between rounded-[18px] border p-4 transition ${isEnabled
                    ? "tc-panel border-[var(--tc-ocean-border)] bg-[var(--tc-panel)] hover:border-[var(--tc-primary)] hover:bg-[var(--tc-soft)] motion-safe:hover:-translate-y-0.5"
                    : "border-slate-200 bg-slate-100/80 opacity-75 dark:border-white/10 dark:bg-slate-900/50"
                }`}
        >
            <div className="flex min-w-0 gap-3">
                <span
                    className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${isEnabled
                            ? "bg-[var(--tc-soft)] text-[var(--tc-primary)]"
                            : "bg-slate-200 text-slate-400 dark:bg-white/5 dark:text-slate-500"
                        }`}
                >
                    <Icon className="h-6 w-6" />
                </span>

                <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-bold text-slate-900 dark:text-white">
                            {t(card.titleKey)}
                        </h2>

                        {card.adminOnly && (
                            <span className="rounded-full bg-rose-50 px-2 py-1 text-[11px] font-bold text-rose-500 dark:bg-rose-500/10 dark:text-rose-300">
                                {t("badges.admin")}
                            </span>
                        )}

                        <span
                            className={`rounded-full px-2 py-1 text-[11px] font-bold ${isEnabled
                                    ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-300"
                                    : "bg-slate-200 text-slate-500 dark:bg-white/10 dark:text-slate-400"
                                }`}
                        >
                            {t(card.statusKey)}
                        </span>
                    </div>

                    <p className="mt-2 text-sm leading-6 text-[var(--tc-muted)]">
                        {t(card.descriptionKey)}
                    </p>
                </div>
            </div>

            <ChevronRight
                className={`mt-1 h-5 w-5 shrink-0 transition ${isEnabled
                        ? "text-slate-300 group-hover:text-indigo-400"
                        : "text-slate-300 dark:text-slate-700"
                    }`}
            />
        </article>
    );

    if (!isEnabled) {
        return <div>{content}</div>;
    }

    return <Link href={card.href === SCREEN_SETTINGS ? `/${locale}${card.href}` : card.href}>{content}</Link>;
}
