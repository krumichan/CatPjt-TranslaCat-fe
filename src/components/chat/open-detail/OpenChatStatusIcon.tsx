"use client";

import type { OpenChatRoomDetail } from "@/types/chat";
import { ArrowRight, Ban, LockKeyhole } from "lucide-react";

/** 参加できない理由を装飾アイコンで補足する。追放は専用表示、満員・閉鎖は鍵、それ以外は移動の矢印を使う。 */
export function OpenChatStatusIcon({ reason }: { reason: OpenChatRoomDetail["joinBlockedReason"] }) {
    if (reason === "BANNED") {
        return <Ban className="h-6 w-6" aria-hidden="true" />;
    }
    if (reason === "ROOM_FULL" || reason === "ROOM_CLOSED") {
        return <LockKeyhole className="h-6 w-6" aria-hidden="true" />;
    }
    return <ArrowRight className="h-6 w-6" aria-hidden="true" />;
}
