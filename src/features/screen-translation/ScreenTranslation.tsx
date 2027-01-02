"use client";

import { useSession } from "next-auth/react";
import { useLocale } from "next-intl";

import { AdminCpuTrial } from "./AdminCpuTrial";
import { screenCopy } from "./messages";
import { ScreenDesk } from "./ScreenDesk";

/** 로그인한 사용자가 바뀌면 기존 캡처와 워커를 제거하고 새 계정의 설정만 읽는다. */
export function ScreenTranslation({ settings = false }: { settings?: boolean }) {
    const { data, status } = useSession();
    const locale = useLocale();
    const text = screenCopy(locale);
    const account = data?.user?.publicId ?? "";
    const session = data?.loginSessionId || account;

    if (status === "loading") return <div className="pt-24" aria-busy="true" />;
    if (!session || status !== "authenticated") {
        return <p role="alert" className="px-6 pt-24">{text("errorSession")}</p>;
    }
    const desk = <ScreenDesk key={session} account={account} login={data?.loginSessionId ?? ""}
        admin={data?.user?.role === "ADMIN"} settings={settings} />;

    // 기존 로그인과 설정 화면에만 시험 진입점을 둔다. 각 요청의 최종 판정은 서버가 맡는다.
    if (settings && data?.user?.role === "ADMIN" && data.loginSessionId &&
        process.env.NEXT_PUBLIC_SCREEN_ADMIN_CPU_TRIAL_ENABLED === "true") {
        return (
            <AdminCpuTrial key={session} login={data.loginSessionId} locale={locale}>
                {desk}
            </AdminCpuTrial>
        );
    }
    return desk;
}
