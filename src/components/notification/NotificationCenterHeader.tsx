import { X } from "lucide-react";
import { useTranslations } from "next-intl";

import NotificationCenterTabs from "@/components/notification/NotificationCenterTabs";
import type { NotificationTab } from "@/components/notification/useNotificationCenter";

type NotificationCenterHeaderProps = {
    activeTab: NotificationTab;
    tabCounts: Record<NotificationTab, number>;
    onTabChange: (tab: NotificationTab) => void;
    onClose: () => void;
};

/** 알림 제목과 탭별 건수를 표시한다. 탭 변경과 모달 닫기는 부모에게 전달한다. */
export default function NotificationCenterHeader({
    activeTab,
    tabCounts,
    onTabChange,
    onClose,
}: NotificationCenterHeaderProps) {
    const t = useTranslations("Notifications");

    return (
        <header className="p-5">
            <div className="flex min-h-16 items-center justify-between gap-4 border-b border-[var(--tc-ocean-border)]">
                <div>
                    <p className="sr-only">
                        {t("eyebrow")}
                    </p>
                    <h2 className="text-xl font-bold">
                        {t("title")}
                    </h2>
                    <p className="sr-only">
                        {t("description")}
                    </p>
                </div>

                <button
                    type="button"
                    onClick={onClose}
                    aria-label={t("close")}
                    className="rounded-full p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-500 dark:hover:bg-white/10 dark:hover:text-white"
                >
                    <X className="h-5 w-5" aria-hidden="true" />
                </button>
            </div>

            <div className="mt-4">
                <NotificationCenterTabs
                    activeTab={activeTab}
                    tabCounts={tabCounts}
                    onTabChange={onTabChange}
                />
            </div>
        </header>
    );
}
