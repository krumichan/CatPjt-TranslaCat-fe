"use client";

import { useLocale, useTranslations } from "next-intl";

import { AppNavigationTooltip } from "@/components/navigation/app/AppNavigationTooltip";
import type { AppNavigationItem } from "@/components/navigation/app/appNavigationTypes";
import { ServiceArt } from "@/components/service-select/ServiceArt";
import { artwork } from "@/components/service-select/homeModel";
import { SCREEN_PATH } from "@/features/screen-translation/model";
import { Link, usePathname } from "@/navigation";

interface AppSidebarItemProps {
    item: AppNavigationItem;
    isActive: boolean;
    isCollapsed: boolean;
    onNavigate?: () => void;
}

/** 指定されたナビゲーション項目を表示する。無効な項目は移動できない表示にし、利用可能な項目には選択コールバックを渡す。 */
export function AppSidebarItem({
    item,
    isActive,
    isCollapsed,
    onNavigate,
}: AppSidebarItemProps) {
    const t = useTranslations("Navigation");
    // 画面翻訳との境界を越えるときはブラウザーに新しい文書を読み込ませる。
    const locale = useLocale();
    const pathname = usePathname();
    const reload = item.href === SCREEN_PATH || pathname === SCREEN_PATH;
    const Destination = reload ? "a" : Link;
    const Icon = item.icon;
    const art = artwork[item.key];
    const label = t(item.labelKey);

    const badge = item.badge ? (
        <span className="rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide text-orange-600 dark:bg-orange-500/15 dark:text-orange-300">
            {t(`badges.${item.badge}`)}
        </span>
    ) : null;

    const commonClassName = `tc-service-accent tc-nav-item group relative flex min-h-11 w-full items-center rounded-xl transition ${isCollapsed
            ? "justify-center px-2"
            : "gap-3 px-3"
        } ${isActive
            ? "shadow-sm"
            : "text-slate-600 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
        }`;

    // 同じラベルとアイコンを使い、利用不可の場合はリンクを組み立てる前に分ける。
    if (item.disabled) {
        return (
            <button
                type="button"
                disabled
                aria-label={`${label} - ${t(
                    "badges.comingSoon",
                )}`}
                data-service={item.key}
                data-active={isActive}
                className={`${commonClassName} cursor-not-allowed opacity-55`}
            >
                <Icon
                    className="tc-nav-icon h-5 w-5 shrink-0"
                    aria-hidden="true"
                />

                {!isCollapsed && (
                    <>
                        <span className="min-w-0 flex-1 truncate text-left text-sm font-bold">
                            {label}
                        </span>
                        {badge}
                    </>
                )}

                {isCollapsed && (
                    <AppNavigationTooltip>
                        {label} · {t("badges.comingSoon")}
                    </AppNavigationTooltip>
                )}
            </button>
        );
    }

    return (
        <Destination
            href={reload ? `/${locale}${item.href}` : item.href}
            aria-current={isActive ? "page" : undefined}
            aria-label={label}
            data-service={item.key}
            data-active={isActive}
            onClick={onNavigate}
            className={commonClassName}
        >
            <ServiceArt name={`tc-${art}`} className="size-8 shrink-0" />

            {!isCollapsed && (
                <>
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                        {label}
                    </span>
                    {badge}
                </>
            )}

            {isCollapsed && (
                <AppNavigationTooltip>
                    {label}
                </AppNavigationTooltip>
            )}
        </Destination>
    );
}
