import type { NextRequest } from "next/server";
import {
    readAccount, updateAccount, type AccountRouteContext,
} from "@/features/account/server/account-route-handlers";

/** App Router에서 검증된 계정 읽기 진입점을 연결한다. */
export async function GET(request: NextRequest, context: AccountRouteContext) {
    return readAccount(request, context);
}

/** App Router의 계정 쓰기 요청을 계정 기능으로 전달한다. */
export async function POST(request: NextRequest, context: AccountRouteContext) {
    return updateAccount(request, context);
}
