"use client";

import { useLocale } from "next-intl";
import { useSession } from "next-auth/react";

import { getCameraCopy } from "@/features/camera-translation/messages";
import { CameraTranslationWorkspace } from "./CameraTranslationWorkspace";
import { WordbookWorkspace } from "./WordbookWorkspace";

/** 로그인 세션이 바뀌면 두 화면의 사진·단어장 상태와 요청을 폐기한다. */
export function TranslationToolsSession({ view }: { view: "camera" | "wordbook" }) {
    const locale = useLocale();
    const { data: session, status } = useSession();
    const copy = getCameraCopy(locale);
    const sessionId = session?.loginSessionId;
    if (status !== "authenticated" || !sessionId) {
        return <main className="mx-auto max-w-4xl px-5 pt-24">{status === "loading" ? copy.loading : copy.login}</main>;
    }

    const Workspace = view === "camera" ? CameraTranslationWorkspace : WordbookWorkspace;
    return <Workspace key={sessionId} sessionId={sessionId} />;
}
