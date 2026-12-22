"use client";

import { useLocale } from "next-intl";
import { useSession } from "next-auth/react";

import { listeningCopy } from "./messages";
import { Studio } from "./Studio";
import styles from "./listening.module.css";

/** 세션이 바뀌면 이전 사용자의 목록과 재생기를 함께 폐기한다. */
export function Listening() {
    const t = listeningCopy(useLocale());
    const { data, status } = useSession();
    const id = data?.loginSessionId;
    if (status !== "authenticated" || !id) {
        return <main className={styles.page}>{t(status === "loading" ? "loading" : "login")}</main>;
    }
    return <Studio key={id} session={id} t={t} />;
}
