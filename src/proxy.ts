import createMiddleware from 'next-intl/middleware';
import { withAuth } from "next-auth/middleware";
import { NextRequest, NextResponse } from 'next/server';
import { locales } from "@/i18n/config";
import { isTerminalAuthError } from "@/lib/authError";
import { isPublicGuidePath, PUBLIC_AUTH_PAGES, stripLocalePrefix } from "@/lib/authPolicy";

const publicPages = PUBLIC_AUTH_PAGES;

const intlMiddleware = createMiddleware({
    locales,
    defaultLocale: 'ko',
    // Next 16 applies proxy middleware again to the internal `/ko` rewrite
    // produced by `as-needed`.  The second pass canonicalizes back to the
    // unprefixed URL, which creates an infinite redirect for authenticated
    // Korean routes.  Keep every locale explicit so protected routes are
    // handled in one pass.
    localePrefix: 'always'
});

const authMiddleware = (locale: string) => withAuth(
    (req) => intlMiddleware(req),
    {
        callbacks: {
            authorized: ({ token }) => !!token && !isTerminalAuthError(token.error),
        },
        pages: {
            signIn: `/${locale}/login`,
            error: `/${locale}/error`
        }
    }
);

export default function middleware(req: NextRequest) {
    const { pathname } = req.nextUrl;

    // 가이드와 앱에서 사용하는 마스코트 WebP만 인증 및 언어 라우팅을 건너뛴다.
    if (/^\/mascots\/(?:white|ink-dark|ink-light)\/(?:accountbook|board|camera|chat|document|friends|guide|home|listening|novel|settings|study|support|voice|webtoon|welcome|wordbook)(?:-still)?\.webp$/.test(pathname)) {
        return NextResponse.next();
    }

    // 배포에 포함한 일반판만 언어 리다이렉트 없이 제공한다. 관리자는 API에서 따로 인증한다.
    if (/^\/listening-assets\/(?:catalog\.json|radio-[a-z0-9-]+-[0-9a-f]{64}\.m4a)$/.test(pathname)) {
        return NextResponse.next();
    }

    // 설계 문서와 전용 정적 자산은 로그인 및 언어 접두사 처리를 건너뛴다.
    if (pathname === '/docs' || pathname.startsWith('/design-docs-assets/')) {
        return NextResponse.next();
    }

    // 기존 공개 영문 가이드는 전용 루트를 유지한다. 다른 영어 앱 화면은 아래 인증·locale 경계를 따른다.
    if (pathname.startsWith('/en/') && isPublicGuidePath(pathname)) {
        return NextResponse.next();
    }

    const purePath = stripLocalePrefix(pathname, locales) || '/';

    // 인증 화면은 정확한 경로만, 가이드는 언어별 문서 하위 경로까지 공개한다.
    const isPublic = publicPages.includes(purePath) || isPublicGuidePath(pathname) || purePath === "/listening";

    if (isPublic) {
        const response = intlMiddleware(req);
        if (purePath === '/mobile/sign-in' || purePath === '/account-deletion') {
            // 앱 승인 화면과 언어 정규화 redirect에만 캐시·referrer·iframe 제한을 적용한다.
            response.headers.set('Cache-Control', 'no-store');
            response.headers.set('Referrer-Policy', 'no-referrer');
            response.headers.set('X-Frame-Options', 'DENY');
            response.headers.set('Content-Security-Policy', "frame-ancestors 'none'");
        }
        return response;
    } else {
        // 인증 판정과 callback URL은 그대로 두고 재로그인 화면도 요청한 표시 언어를 유지한다.
        const segment = pathname.split('/')[1];
        const locale = locales.find((item) => item === segment) ?? 'ko';
        return (authMiddleware(locale) as unknown as (req: NextRequest) => NextResponse)(req);
    }
}

export const config = {
    matcher: [
        /*
         * 아래 경로로 시작하는 요청을 제외한 모든 경로에 미들웨어를 적용합니다:
         * - api (API 라우트)
         * - _next/static (정적 파일)
         * - _next/image (이미지 최적화 파일)
         * - images (퍼블릭 이미지 폴더)
         * - favicon.ico (파비콘)
         * - .svg로 끝나는 파일
         */
        '/((?!api|_next/static|_next/image|images|workers|favicon.ico|.*\\.svg).*)'
    ],
};
