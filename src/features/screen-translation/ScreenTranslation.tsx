"use client";

import { useSession } from "next-auth/react";
import { useLocale } from "next-intl";

import { screenCopy } from "./messages";
import { ScreenDesk } from "./ScreenDesk";

/** 로그인한 사용자가 바뀌면 기존 캡처와 워커를 제거하고 새 계정의 설정만 읽는다. */
export function ScreenTranslation({ settings = false }: { settings?: boolean }) {
    const { data, status } = useSession();
    const text = screenCopy(useLocale());
    const account = data?.user?.publicId ?? "";
    const session = data?.loginSessionId || account;

    if (status === "loading") return <div className="pt-24" aria-busy="true" />;
    if (!session || status !== "authenticated") {
        return <p role="alert" className="px-6 pt-24">{text("errorSession")}</p>;
    }
    return <ScreenDesk key={session} account={account} login={data?.loginSessionId ?? ""}
        admin={data?.user?.role === "ADMIN"} settings={settings} />;
}
