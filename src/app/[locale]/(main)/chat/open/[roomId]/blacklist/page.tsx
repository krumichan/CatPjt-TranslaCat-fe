import { notFound, redirect } from "next/navigation";

interface OpenChatBlacklistRoutePageProps {
    params: Promise<{
        locale: string;
        roomId: string;
    }>;
}

/** 공개 채팅의 기존 차단 목록 링크를 현재 방 화면으로 옮긴다. 잘못된 ID를 받으면 404를 반환한다. */
export default async function OpenChatBlacklistRoutePage({
    params,
}: OpenChatBlacklistRoutePageProps) {
    const { locale, roomId: roomIdParam } = await params;
    const roomId = Number(roomIdParam);

    if (!Number.isSafeInteger(roomId) || roomId <= 0) {
        notFound();
    }

    redirect(`/${locale}/chat/rooms/${roomId}?openBlacklist=1`);
}
