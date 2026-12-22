"use client";

import { useLocale } from "next-intl";
import { useSession } from "next-auth/react";

import { listeningCopy } from "./messages";
import { Library } from "./Library";
import styles from "./listening.module.css";

/** 기본판은 방문자에게도 열고, 관리자 세션이 바뀌면 전용 플레이어와 자막을 함께 폐기한다. */
export function RadioLibrary() {
    const { data, status } = useSession();
    const t = listeningCopy(useLocale());
    const adminId = status === "authenticated" && data?.user.role === "ADMIN" && data.accessToken
        && data.user.publicId && !data.error ? data.loginSessionId : undefined;
    return <Library key={adminId ?? "public"} admin={!!adminId} t={t} />;
}
