import type { Session } from "next-auth";
import { getSession } from "next-auth/react";

import {
    isTemporaryAuthError,
    isTerminalAuthError,
} from "@/lib/authError";
import { notifyAuthUnauthorized } from "@/lib/authEvents";

// 웹 브라우저 실행 - CodeBuild 환경 변수 정의가 필요.
// CodeBuild 환경 변수는 Build 단계에서 값이 들어감.
// getSession -> Session 사용으로 웹 브라우저에서 API 송신을 수행함.
// Task Definition 환경 변수는 서버 전용으로 웹 브라우저가 읽을 수 없음.
// 따라서, CodeBuild 환경 변수를 사용해서 Build 단계에 구울 필요가 있음.
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL;
const ANALYSIS_API_BASE_URL = process.env.NEXT_PUBLIC_ACCOUNT_BOOK_ANALYSIS_API_URL;
const DOCUMENT_API_BASE_URL = process.env.NEXT_PUBLIC_DOCUMENT_TRANSLATION_API_URL;
const CORE_PROFILE_PATH = "/users/me/profile";
const CORE_AUTH_CHECK_TIMEOUT_MS = 3000;

/** 문서 전용 HTTPS 입구를 반환한다. 미설정이면 undefined이고 주소가 공개 API 계약에서 벗어나면 설정 오류다. */
export function documentTranslationApiBaseUrl(): string | undefined {
    const configured = DOCUMENT_API_BASE_URL?.trim();
    if (!configured) return undefined;

    const base = new URL(configured);
    if (
        base.protocol !== "https:"
        || base.username
        || base.password
        || base.search
        || base.hash
        || base.pathname.replace(/\/+$/, "") !== "/api/v1"
    ) {
        throw new Error("Invalid document translation API base URL");
    }
    return base.href.replace(/\/+$/, "");
}

/** 정해진 HTTP 메서드와 문서 경로에만 전용 API 주소를 적용할 수 있는지 반환한다. */
function isDocumentApiRequest(path: string, method = "GET"): boolean {
    const uuid = "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}";
    const verb = method.toUpperCase();
    return verb === "GET" && new RegExp(`^/document-translations/${uuid}(?:/download)?$`, "i").test(path)
        || verb === "POST" && (path === "/document-translations"
            || new RegExp(`^/document-translations/${uuid}/(?:cancel|retry)$`, "i").test(path));
}

/** 메서드에 맞는 가계부 분석 경로에서만 전용 원점을 사용한다. 미설정이나 다른 경로는 공용 API 주소를 유지한다. */
function requestApiBaseUrl(endpoint: string, method = "GET") {
    // 긴 분석과 그 결과 조회만 별도 원점으로 보내고 다른 업무 API는 유지한다.
    const path = endpoint.split("?")[0];
    const analysisWrite = /^\/account-books\/[1-9]\d*\/spending-analysis(?:\/jobs(?:\/[1-9]\d*\/cancel)?)?$/;
    const analysisRead = /^\/account-books\/[1-9]\d*\/spending-analysis\/(?:snapshot|history(?:\/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})?|jobs\/(?:current|[1-9]\d*))$/;
    const isAnalysis = (method.toUpperCase() === "POST" && analysisWrite.test(path))
        || (method.toUpperCase() === "GET" && analysisRead.test(path));
    const configured = ANALYSIS_API_BASE_URL?.trim();
    if (!isAnalysis || !configured) return API_BASE_URL;

    // 명시한 공개 설정이 잘못되면 인증 헤더를 다른 경로로 보내지 않는다.
    const base = new URL(configured);
    if (base.protocol !== "https:" || base.username || base.password || base.search || base.hash
        || base.pathname.replace(/\/+$/, "") !== "/api/v1") {
        throw new Error("Invalid account book analysis API base URL");
    }
    return base.href.replace(/\/+$/, "");
}

/** 현재 로그인 세션의 Bearer로 요청한다. 응답은 호출자에게 반환하고 Core가 확인한 인증 실패만 세션 관리자에 전달한다. */
export const apiClient = async (
    endpoint: string,
    options: RequestInit = {},
    expectedLoginSessionId?: string,
) => {
    const session = await requestSession(options.signal);

    // 세션 조회 중 계정이 바뀌었다면 이전 화면의 요청을 새 사용자로 전송하지 않는다.
    if (expectedLoginSessionId && session?.loginSessionId !== expectedLoginSessionId) {
        throw new DOMException("로그인 세션이 변경되었습니다.", "AbortError");
    }

    if (!session) {
        return unauthorizedResponse();
    }

    if (isTerminalAuthError(session.error)) {
        await notifyRequestUnauthorized(expectedLoginSessionId, options.signal);
        return unauthorizedResponse();
    }

    if (isTemporaryAuthError(session.error)) {
        const accessTokenExpires = session.user.accessTokenExpires ?? 0;
        const accessTokenExpired = accessTokenExpires <= Date.now();

        if (!session.accessToken || accessTokenExpired) {
            return temporarilyUnavailableResponse(session.refreshRetryAt);
        }
    }

    if (!session.accessToken) {
        await notifyRequestUnauthorized(expectedLoginSessionId, options.signal);
        return unauthorizedResponse();
    }

    const headers: Record<string, string> = {
        ...(options.headers as Record<string, string>),
    };

    // 문서 전용 경로에서는 Office 파일의 명시적 octet-stream 타입을 보존한다.
    const path = endpoint.split("?")[0];
    const documentBase = isDocumentApiRequest(path, options.method) ? documentTranslationApiBaseUrl() : undefined;
    if (!(options.body instanceof FormData) && !(documentBase && headers["Content-Type"])) {
        headers["Content-Type"] = "application/json";
    }

    headers.Authorization = `Bearer ${session.accessToken}`;

    const apiUrl = `${documentBase ?? requestApiBaseUrl(endpoint, options.method)}${endpoint}`;
    const init = {
        ...options,
        headers,
    };
    if (documentBase) {
        init.redirect = "error";
    }

    const response = await fetch(apiUrl, init);

    if (response.status === 401) {
        await notifyCoreUnauthorized(apiUrl, options, session, expectedLoginSessionId);
    }

    return response;
};

// 기능 응답만으로 로그인 전체를 종료할 수 없으므로 기존 Core 프로필에서 같은 Bearer를 확인한다.
async function notifyCoreUnauthorized(
    requestUrl: string,
    options: RequestInit,
    originalSession: Session,
    expectedLoginSessionId?: string,
) {
    const coreProfileUrl = API_BASE_URL && `${API_BASE_URL.replace(/\/+$/, "")}${CORE_PROFILE_PATH}`;
    const signal = options.signal;

    // 계정이 바뀌거나 토큰이 갱신된 뒤 도착한 실패는 현재 로그인에 적용하지 않는다.
    const matchesOriginalSession = async () => {
        signal?.throwIfAborted();
        const session = await requestSession(signal);
        if (expectedLoginSessionId && session?.loginSessionId !== expectedLoginSessionId) {
            throw new DOMException("로그인 세션이 변경되었습니다.", "AbortError");
        }
        return session?.loginSessionId === originalSession.loginSessionId
            && session?.accessToken === originalSession.accessToken;
    };
    // Core 주소가 없어도 401을 호출자에게 돌려주기 전에 로그인 경계를 확인한다.
    if (!await matchesOriginalSession() || !coreProfileUrl) {
        return;
    }

    // 이미 Core 프로필이 같은 토큰을 거부한 요청은 다시 확인할 필요가 없다.
    const isCoreProfile = requestUrl === coreProfileUrl && (options.method ?? "GET").toUpperCase() === "GET";
    if (!isCoreProfile) {
        let confirmation: Response | undefined;
        try {
            const timeout = AbortSignal.timeout(CORE_AUTH_CHECK_TIMEOUT_MS);
            confirmation = await fetch(coreProfileUrl, {
                method: "GET",
                headers: { Authorization: `Bearer ${originalSession.accessToken}` },
                cache: "no-store",
                redirect: "error",
                signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
            });
        } catch {
            // 확인 요청의 전송 실패나 시간 초과만으로는 인증 거부를 판정할 수 없다.
        }

        // Core 결과와 관계없이 로그인 변경과 호출자 취소를 확인한 뒤 원래 401을 처리한다.
        if (!await matchesOriginalSession() || confirmation?.status !== 401) {
            return;
        }
    }

    notifyAuthUnauthorized();
}

/** 인증 실패를 세션 관리자에 전달한다. 요청 도중 지정된 로그인 세션이 바뀌면 종료 이벤트를 보내기 전에 취소 오류를 낸다. */
async function notifyRequestUnauthorized(expectedLoginSessionId?: string, signal?: AbortSignal | null) {
    // 이전 계정의 늦은 인증 실패가 현재 계정을 로그아웃시키지 않게 다시 확인한다.
    if (expectedLoginSessionId) {
        const currentSession = await requestSession(signal);

        if (currentSession?.loginSessionId !== expectedLoginSessionId) {
            throw new DOMException("로그인 세션이 변경되었습니다.", "AbortError");
        }
    }

    notifyAuthUnauthorized();
}

/** 브라우저의 현재 로그인 세션을 읽는다. 신호가 있는 호출은 세션 조회를 기다리는 동안에도 취소될 수 있다. */
async function requestSession(signal?: AbortSignal | null) {
    if (!signal) {
        return getSession();
    }

    // 인증 조회도 요청 제한 시간에 포함해 세션 응답 지연이 화면을 잠그지 않게 한다.
    signal.throwIfAborted();
    let onAbort: () => void = () => { };
    const aborted = new Promise<never>((_, reject) => {
        onAbort = () => reject(signal.reason ?? new DOMException("요청이 취소되었습니다.", "AbortError"));
        signal.addEventListener("abort", onAbort, { once: true });
    });

    // 조회가 끝나는 시점과 취소를 경합시켜 다른 브라우저 요청과 같은 종료 규약을 사용한다.
    try {
        return await Promise.race([getSession(), aborted]);
    } finally {
        signal.removeEventListener("abort", onAbort);
    }
}

function unauthorizedResponse(): Response {
    return new Response(null, {
        status: 401,
    });
}

/** 임시 세션 실패를 503으로 표현한다. 재시도 시각은 밀리초로 받아 최소 1초, 없으면 5초의 Retry-After를 제공한다. */
function temporarilyUnavailableResponse(
    retryAt?: number,
): Response {
    const retryAfterSeconds = retryAt
        ? Math.max(Math.ceil((retryAt - Date.now()) / 1000), 1)
        : 5;

    return new Response(null, {
        status: 503,
        headers: {
            "Retry-After": String(retryAfterSeconds),
        },
    });
}
