"use client";

import { useLocale } from "next-intl";
import { useSession } from "next-auth/react";

import { listeningCopy } from "./messages";
import { Library } from "./Library";

/** 기본판은 방문자에게도 열고, 관리자 세션이 바뀌면 전용 플레이어와 자막을 함께 폐기한다. */
export function RadioLibrary() {
    const { data, status } = useSession();
    const t = listeningCopy(useLocale());
    const id = status === "authenticated" && data?.accessToken && data.user.publicId && !data.error
        ? data.loginSessionId : undefined;
    const admin = !!id && data?.user.role === "ADMIN";
    const reviewId = process.env.NEXT_PUBLIC_LISTENING_REVIEW_ENABLED === "true" ? id : undefined;

    // 로그아웃이나 역할 변경 시 기존 복습 목록과 전용 음원을 폐기한다.
    if (status === "loading") return <main role="status">{t("loading")}</main>;
    const scope = "tc:listening:1:" + (id ? data?.user.publicId : "guest") + (admin ? ":admin" : ":public");
    return <Library key={JSON.stringify([id, scope])} scope={scope} admin={admin} session={reviewId} readingSession={id} t={t} />;
}
