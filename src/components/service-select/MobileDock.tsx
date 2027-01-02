"use client";

import { CircleUserRound, House, MessagesSquare, PanelsTopLeft } from "lucide-react";
import { useTranslations } from "next-intl";
import { useSession } from "next-auth/react";
import useSWR from "swr";
import type { ChatNotificationSummary } from "@/types/chatNotification";
import { Link, usePathname } from "@/navigation";

const destinations = [
    ["/", "home", House],
    ["/chat", "chat", MessagesSquare],
    ["/boards", "boards", PanelsTopLeft],
    ["/settings", "me", CircleUserRound],
] as const;

/** 주요 목록 화면에서만 하단 탐색을 제공해 채팅 입력기와 낭독 제어를 가리지 않는다. */
export function MobileDock() {
    const path = usePathname();
    const t = useTranslations("Navigation");
    // 알림 벨이 갱신한 요약만 구독한다. 추가 요청이나 WebSocket 연결은 만들지 않는다.
    const { data: session } = useSession();
    const { data } = useSWR<ChatNotificationSummary>(
        session?.loginSessionId ? ["chat-notification-summary", session.loginSessionId] : null,
        null,
    );
    const count = data?.unreadChatMessageCount ?? 0;
    if (!destinations.some(([href]) => href === path)) return null;

    return (
        <nav aria-label={t("primaryNavigation")} data-testid="mobile-dock"
            className="tc-dock relative z-20 mx-3 mb-[max(.5rem,env(safe-area-inset-bottom))] flex shrink-0 rounded-3xl border border-slate-200 bg-white p-1 shadow-sm lg:hidden dark:border-white/10 dark:bg-[#192c3f]">
            {destinations.map(([href, label, Icon]) => (
                <Link key={href} href={href} aria-current={path === href ? "page" : undefined}
                    className="flex min-h-12 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-2xl text-xs font-semibold text-slate-600 aria-[current=page]:bg-indigo-50 aria-[current=page]:text-indigo-700 dark:text-slate-300 dark:aria-[current=page]:bg-white/10 dark:aria-[current=page]:text-blue-200">
                    <span className="relative">
                        <Icon aria-hidden="true" size={20} />
                        {label === "chat" && count > 0 && (
                            <span className="absolute -top-1 left-4 min-w-4 rounded-full bg-red-600 px-1 text-center text-[10px] leading-4 text-white">
                                {count > 99 ? "99+" : count}
                            </span>
                        )}
                    </span>
                    {t(label)}
                </Link>
            ))}
        </nav>
    );
}
