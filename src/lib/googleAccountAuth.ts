import NextAuth, { type NextAuthOptions } from "next-auth";
import GoogleProvider from "next-auth/providers/google";
import { NextRequest, NextResponse } from "next/server";

import { authOptions } from "@/lib/auth";
import {
    clearGoogleFlow, GOOGLE_FLOW_COOKIE, GOOGLE_REAUTH_COOKIE, DELETION_REAUTH_COOKIE,
    readAuthCookie, writeAuthCookie,
} from "@/lib/authFlowCookies";
import type { GoogleFlowContext, GoogleReauthContext } from "@/lib/authFlowCookies";
import { sameAuthSession } from "@/lib/authPolicy";
import { requireAuthSession } from "@/lib/authRouteHelpers";
import { AuthRequestError, requestServerAuth } from "@/services/authService";
import { locales } from "@/i18n/config";

type RouteContext = { params: Promise<{ nextauth: string[] }> };

// 인증 결과를 허용 로케일의 계정 설정 또는 계정 삭제 페이지로 돌려보내는 URL을 만든다.
function accountUrl(request: NextRequest, flow: GoogleFlowContext | null, result: string) {
    const locale = flow && locales.some((item) => item === flow.locale) ? flow.locale : "ko";
    const path = flow?.purpose === "DELETE_ACCOUNT" ? "account-deletion" : "settings/account";
    return new URL(`/${locale}/${path}?google=${encodeURIComponent(result)}`, process.env.NEXTAUTH_URL ?? request.url);
}

/** 기존 로그인과 별개인 Google 연결·재인증을 현재 로그인 세션 안에서 완료한다. 해당 흐름이 없으면 NextAuth 기본 경로로 보낸다. */
export async function handleAuthentication(request: NextRequest, context: RouteContext) {
    const [action, provider] = (await context.params).nextauth;
    const rawFlow = request.cookies.get(GOOGLE_FLOW_COOKIE)?.value;
    if (provider !== "google" || !["signin", "callback"].includes(action) || !rawFlow) {
        return NextAuth(authOptions)(request, context);
    }

    // 링크 의도는 암호화 쿠키와 현재 로그인 세션으로 확인한다. 만료 시 일반 로그인으로 넘어가지 않는다.
    const flow = await readAuthCookie<GoogleFlowContext>(GOOGLE_FLOW_COOKIE, rawFlow);
    let session;
    try {
        session = await requireAuthSession();
    } catch {
        session = null;
    }
    if (
        !flow ||
        flow.validUntil <= Date.now() ||
        !sameAuthSession(flow, session) ||
        (action === "callback" &&
            (!flow.oauthState || flow.oauthState !== request.nextUrl.searchParams.get("state")))
    ) {
        const response = NextResponse.redirect(accountUrl(request, flow, "GOOGLE_FLOW_EXPIRED"));
        clearGoogleFlow(response);
        return response;
    }


    // 현재 로그인과 요청 상태가 맞은 경우에만 Google 처리기를 구성해 계정 연결 응답을 받을 수 있게 한다.
    let completed = false;
    let failure = "GOOGLE_FLOW_FAILED";
    let reauth: GoogleReauthContext | undefined;
    const options: NextAuthOptions = {
        ...authOptions,
        providers: [
            GoogleProvider({
                clientId: process.env.GOOGLE_CLIENT_ID!,
                clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
                authorization: { params: { scope: "openid email profile", nonce: flow.nonce, prompt: "select_account" } },
                // NextAuth의 state/PKCE 검증을 유지하고 BE가 발급한 nonce도 검증한다.
                token: {
                    async request({ client, params, checks, provider: oauthProvider }) {
                        const tokens = await client.callback(oauthProvider.callbackUrl, params, { ...checks, nonce: flow.nonce });
                        return { tokens };
                    },
                },
            }),
            ...authOptions.providers.filter((item) => item.id !== "google"),
        ],
        callbacks: {
            ...authOptions.callbacks,
            /** Google ID 토큰으로 원래 계정의 요청을 완료하고 돌아갈 주소를 반환한다. 새 앱 세션 토큰을 발급하는 일반 콜백과 구분한다. */
            async signIn({ account }) {
                if (!account?.id_token || account.provider !== "google") return false;
                try {
                    const deleting = flow.purpose === "DELETE_ACCOUNT";
                    const result = await requestServerAuth<{ linked?: boolean; reauthToken?: string; reauthenticationToken?: string; expiresIn?: number }>(
                        deleting ? "/users/me/deletion-reauthentication/google/complete" : "/auth/account/google/complete",
                        { intentToken: flow.intentToken, idToken: account.id_token }, session!.accessToken,
                    );

                    // 같은 요청의 서버 결과가 돌아온 뒤 연결 성공과 단기 재인증 증명을 따로 검사한다.
                    if (flow.purpose === "REAUTHENTICATE" || deleting) {
                        const proof = deleting ? result.body.reauthenticationToken : result.body.reauthToken;
                        if (!proof || !result.body.expiresIn) throw new AuthRequestError("GOOGLE_FLOW_FAILED", 502);
                        reauth = {
                            reauthToken: proof,
                            publicId: flow.publicId, loginSessionId: flow.loginSessionId,
                            validUntil: Date.now() + Math.min(result.body.expiresIn, 300) * 1000,
                        };
                    } else if (!result.body.linked) {
                        throw new AuthRequestError("GOOGLE_FLOW_FAILED", 502);
                    }
                    completed = true;
                    // URL 반환은 NextAuth JWT 발급 전에 종료되어 원래 로그인 세션이 유지된다.
                    return accountUrl(request, flow, flow.purpose === "LINK" ? "linked" : "reauthenticated").toString();
                } catch (error) {
                    failure = error instanceof AuthRequestError ? error.code : "GOOGLE_FLOW_FAILED";
                    return accountUrl(request, flow, failure).toString();
                }
            },
        },
    };

    const result: Response = await NextAuth(options)(request, context);
    const response = new NextResponse(result.body, { status: result.status, headers: result.headers });
    if (action === "signin") {
        // 실제 OAuth state를 연결 시도에 묶어 다른 탭이나 이전 callback을 거부한다.
        const data = await response.clone().json().catch(() => null);
        const url = data?.url ?? response.headers.get("location");
        const state = typeof url === "string" ? new URL(url, request.url).searchParams.get("state") : null;
        if (state) {
            await writeAuthCookie(response, GOOGLE_FLOW_COOKIE, { ...flow, oauthState: state }, 900);
        } else {
            clearGoogleFlow(response);
        }
        return response;
    }


    // 최초 흐름은 콜백에서 소비한다. 완료 결과의 목적이 재인증이고 증명이 있을 때만 별도 쿠키로 전달한다.
    clearGoogleFlow(response);
    if (completed && reauth) {
        await writeAuthCookie(response, flow.purpose === "DELETE_ACCOUNT" ? DELETION_REAUTH_COOKIE : GOOGLE_REAUTH_COOKIE, reauth, 300);
    }
    // 사용자가 Google에서 취소하거나 OAuth 검증이 실패한 경우에도 설정으로 복귀한다.
    response.headers.set("location", accountUrl(request, flow, completed
        ? flow.purpose === "LINK" ? "linked" : "reauthenticated"
        : failure).toString());
    return response;
}
