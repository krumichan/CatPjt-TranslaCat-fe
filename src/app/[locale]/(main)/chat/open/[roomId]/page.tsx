import { notFound } from "next/navigation";

import { OpenChatDetailPage } from "@/components/chat/open-detail/OpenChatDetailPage";

interface OpenChatDetailRoutePageProps {
    params: Promise<{
        locale: string;
        roomId: string;
    }>;
    searchParams: Promise<{ notice?: string }>;
}

/** 양의 정수 방 ID로 공개 채팅의 상세 진입점을 연다. 잘못된 방 ID는 404로 처리하고 차단 안내는 지정 쿼리에서만 연다. */
export default async function OpenChatDetailRoutePage({
    params,
    searchParams,
}: OpenChatDetailRoutePageProps) {
    const [{ roomId: roomIdParam }, query] = await Promise.all([
        params,
        searchParams,
    ]);
    const roomId = Number(roomIdParam);

    if (!Number.isSafeInteger(roomId) || roomId <= 0) {
        notFound();
    }

    return (
        <OpenChatDetailPage
            roomId={roomId}
            showBannedNotice={query.notice === "banned"}
        />
    );
}
