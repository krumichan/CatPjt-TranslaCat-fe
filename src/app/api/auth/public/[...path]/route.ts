import type { NextRequest } from "next/server";

import { authJson, authRouteError, readAuthRequest, requireSameOrigin } from "@/lib/authRouteHelpers";
import { AuthRequestError, requestServerAuth } from "@/services/authService";

const endpoints: Record<string, string> = {
    "email/challenges": "/auth/email/challenges",
    "email/verify": "/auth/email/verify",
    register: "/auth/register",
};

/** 동일 출처에서 전달된 비회원 인증 요청을 허용된 서버 경로에 연결한다. 요청·업무 오류는 공통 인증 응답 형식으로 돌려준다. */
export async function POST(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
    try {
        // 비회원 인증 요청만 허용하며 임의의 BE 경로를 프록시하지 않는다.
        requireSameOrigin(request);
        const endpoint = endpoints[(await context.params).path.join("/")];
        if (!endpoint) throw new AuthRequestError("INVALID_REQUEST", 404);
        const body = await readAuthRequest(request);
        const result = await requestServerAuth(endpoint, body);
        return authJson(result.body);
    } catch (error) {
        return authRouteError(error);
    }
}
