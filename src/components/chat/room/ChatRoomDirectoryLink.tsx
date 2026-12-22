"use client";

import { Globe2, MessageCircle, Users } from "lucide-react";
import { useTranslations } from "next-intl";

import { ChatRoomAvatar } from "@/components/chat/common/ChatRoomAvatar";
import { ChatUnreadBadge } from "@/components/chat/list/ChatUnreadBadge";
import { Link } from "@/navigation";
import type { ChatRoomListItem } from "@/types/chat";
import { getRoomTypeTranslationKey } from "@/utils/chat/chatRoomTypeLabel";
import { resolveChatRoomDisplay } from "@/utils/chatRoomDisplay";

type Props = { room: ChatRoomListItem; current: boolean; unread: number };

/** 허브와 같은 표시 이름·아바타·읽지 않은 메시지 수를 쓰고, 현재 방은 다시 진입할 수 없게 표시한다. */
export function ChatRoomDirectoryLink({ room, current, unread }: Props) {
    const t = useTranslations("ChatRoomList");
    const display = resolveChatRoomDisplay(room, {
        friendDirectTitle: t("friend.directTitle"),
        untitledTitle: t("untitledRoom"),
    });
    const Icon = room.roomType === "OPEN" ? Globe2 : room.roomType === "GROUP" ? Users : MessageCircle;
    const row = "flex min-w-0 items-center gap-3 rounded-2xl p-3";

    // 좁은 목록에서 방 이름은 한 줄로만 축약하고 읽지 않은 개수와 방 유형은 별도로 유지한다.
    const content = (
        <>
            {display.isFriendDirectRoom ? (
                <ChatRoomAvatar alt="" profileImageUrl={display.profileImageUrl} />
            ) : (
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    <Icon className="size-5" aria-hidden="true" />
                </span>
            )}
            <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold" title={display.title}>{display.title}</span>
                <span className="block truncate text-xs text-slate-600 dark:text-slate-300">
                    {t(getRoomTypeTranslationKey(room.roomType))}
                    {room.roomType !== "DIRECT" && <> · {t("members.count", { count: room.memberCount })}</>}
                </span>
            </span>
            {unread > 0 && <ChatUnreadBadge count={unread} roomId={room.id} />}
        </>
    );

    return current ? (
        <div aria-current="page" className={row + " bg-blue-50 text-blue-800 dark:bg-blue-950 dark:text-blue-200"}>
            {content}
        </div>
    ) : (
        <Link
            href={`/chat/rooms/${room.id}`}
            prefetch={false}
            className={row + " text-slate-900 transition-colors hover:bg-slate-50 dark:text-slate-100 dark:hover:bg-slate-800"}
        >
            {content}
        </Link>
    );
}
