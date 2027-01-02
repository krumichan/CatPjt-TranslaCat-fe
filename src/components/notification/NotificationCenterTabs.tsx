import { BellRing, Inbox, MessageCircle } from "lucide-react";
import { useTranslations } from "next-intl";

import type { NotificationTab } from "@/components/notification/useNotificationCenter";

type NotificationCenterTabsProps = {
    activeTab: NotificationTab;
    tabCounts: Record<NotificationTab, number>;
    onTabChange: (tab: NotificationTab) => void;
};

const TABS: {
    key: NotificationTab;
    labelKey: string;
    icon: typeof MessageCircle;
}[] = [
        {
            key: "CHAT",
            labelKey: "tabs.chat",
            icon: MessageCircle,
        },
        {
            key: "ACTIVITY",
            labelKey: "tabs.activity",
            icon: BellRing,
        },
        {
            key: "INVITATION",
            labelKey: "tabs.invitation",
            icon: Inbox,
        },
    ];

/** 채팅·활동·초대 탭의 선택 상태와 각각의 건수를 표시한다. 클릭한 탭 키를 상위 상태에 전달한다. */
export default function NotificationCenterTabs({
    activeTab,
    tabCounts,
    onTabChange,
}: NotificationCenterTabsProps) {
    const t = useTranslations("Notifications");

    return (
        <div className="tc-tabs">
            {TABS.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.key;
                const count = tabCounts[tab.key];

                return (
                    <button
                        key={tab.key}
                        type="button"
                        onClick={() => onTabChange(tab.key)}
                        aria-pressed={isActive}
                        className="min-w-0"
                    >
                        <Icon className="sr-only" aria-hidden="true" />
                        <span className="truncate">{t(tab.labelKey)}</span>
                        {count > 0 && (
                            <span
                                className="tc-count inline-flex min-w-5 shrink-0 justify-center px-1.5 py-0.5 text-[10px]"
                            >
                                {count > 99 ? "99+" : count}
                            </span>
                        )}
                    </button>
                );
            })}
        </div>
    );
}
