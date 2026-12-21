import { requireAuthSession } from "@/lib/authRouteHelpers";
import { privateTrack, unavailable } from "@/features/listening/serverAccess";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** 서버에서 로그인 상태를 다시 읽고 관리자 전용 자막과 음원을 전달한다. */
export async function GET(request: Request, context: { params: Promise<{ file: string }> }) {
    if (process.env.NEXT_PUBLIC_LISTENING_ENABLED === "false") return unavailable();
    const session = await requireAuthSession().catch(() => null);
    if (!session) return unavailable();

    // 업스트림이나 네트워크 오류에서 토큰과 내부 호스트 정보를 응답하지 않는다.
    try {
        const { file } = await context.params;
        return await privateTrack(request, file, session, process.env.API_URL);
    } catch {
        return unavailable(503);
    }
}

export const HEAD = GET;
