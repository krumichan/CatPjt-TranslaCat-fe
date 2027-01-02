"use client";

import { ArrowUpRight } from "lucide-react";
import { useSession } from "next-auth/react";
import { useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";

import { ChatRoomDirectoryLink } from "@/components/chat/room/ChatRoomDirectoryLink";
import { useChatInbox, useChatRoomDirectory } from "@/hooks/chat/useChatRoomDirectory";
import { Link } from "@/navigation";

const DESKTOP = "(min-width: 60rem)";

// 창 크기가 바뀌어도 대화 본문과 입력창은 다시 마운트하지 않는다.
function subscribeDesktop(notify: () => void) {
    const media = window.matchMedia(DESKTOP);
    media.addEventListener("change", notify);
    return () => media.removeEventListener("change", notify);
}

/** 넓은 화면에서만 방 목록을 열어 모바일에서는 목록 조회와 탐색 순서를 추가하지 않는다. */
export function ChatRoomDirectory({ roomId }: { roomId: number }) {
    const wide = useSyncExternalStore(subscribeDesktop, () => window.matchMedia(DESKTOP).matches, () => false);
    const { data } = useSession();
    const sessionId = wide ? data?.loginSessionId ?? null : null;

    // 공용 알림에서 이미 갱신하는 로그인별 목록을 읽는다. 좁은 화면에는 조회 키를 넘기지 않는다.
    const t = useTranslations("ChatRoomList");
    const directory = useChatRoomDirectory(sessionId);
    const { data: inbox } = useChatInbox(sessionId);
    if (!sessionId) return null;

    // 현재 사용자가 참여한 방에만 같은 방 ID의 읽음 정보를 겹친다.
    const recent = new Map(inbox?.items.map((item) => [item.roomId, item]));
    const rooms = (directory.data?.chatRooms ?? [])
        .filter((room) => ["DIRECT", "GROUP", "OPEN"].includes(room.roomType))
        .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));

    return (
        <nav
            aria-label={t("title")}
            data-testid="chat-room-directory"
            className="hidden h-full w-72 shrink-0 flex-col border-r border-slate-200 bg-white pt-15 dark:border-slate-800 dark:bg-slate-900 min-[960px]:flex 2xl:w-80"
        >
            <Link
                href="/chat"
                className="flex min-h-16 shrink-0 items-center justify-between gap-2 px-5 text-lg font-bold text-slate-900 hover:text-blue-700 dark:text-slate-100"
            >
                {t("title")}
                <ArrowUpRight className="size-4" aria-hidden="true" />
            </Link>
            <div className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain px-3 pb-5">
                {directory.isError ? (
                    <div className="space-y-2 p-3 text-sm">
                        <p role="alert">{t("error.loadFailed")}</p>
                        <button
                            type="button"
                            className="min-h-11 text-blue-700 underline dark:text-blue-300"
                            onClick={() => void directory.mutate((current) => current, true)}
                        >
                            {t("error.retry")}
                        </button>
                    </div>
                ) : rooms.length === 0 && (
                    <p role="status" className="p-3 text-sm text-slate-500 dark:text-slate-400">
                        {directory.isLoading ? t("loading") : t("empty.title")}
                    </p>
                )}
                {rooms.map((room) => (
                    <ChatRoomDirectoryLink
                        key={room.id}
                        room={room}
                        current={room.id === roomId}
                        unread={recent.get(room.id)?.unreadCount ?? room.unreadCount}
                    />
                ))}
            </div>
        </nav>
    );
}
