"use client";

import { Bell } from "lucide-react";
import { useTranslations } from "next-intl";
import { type Ref, useState } from "react";

import NotificationCenterModal from "@/components/notification/NotificationCenterModal";
import { useNotificationCenter } from "@/components/notification/useNotificationCenter";

/** 전체 미확인 건수와 알림 열기 버튼을 표시한다. 모달 상태를 관리하며 열 때 알림을 새로 읽는다. */
export default function NotificationBell({ buttonRef }: { buttonRef?: Ref<HTMLButtonElement> }) {
    const t = useTranslations("Notifications");
    const [isOpen, setIsOpen] = useState(false);

    const notification = useNotificationCenter();

    /** 조회를 기다리지 않고 모달을 연다. 열려 있는 화면에서 새 조회 결과와 오류를 표시할 수 있게 한다. */
    const handleOpen = async () => {
        setIsOpen(true);
        await notification.refreshNotifications();
    };

    return (
        <>
            <button
                ref={buttonRef}
                type="button"
                onClick={handleOpen}
                className="relative tc-icon"
                aria-label={t("button")}
                aria-haspopup="dialog"
                aria-expanded={isOpen}
            >
                <Bell
                    size={20}
                    className="text-slate-700 dark:text-slate-100"
                />

                {notification.unreadCount > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--tc-action)] px-1.5 text-[11px] font-bold text-white shadow-sm">
                        {notification.unreadCount > 99
                            ? "99+"
                            : notification.unreadCount}
                    </span>
                )}
            </button>

            <NotificationCenterModal
                isOpen={isOpen}
                notification={notification}
                onClose={() => setIsOpen(false)}
            />
        </>
    );
}
