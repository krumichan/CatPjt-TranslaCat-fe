"use client";

import { useLocale } from "next-intl";
import { useSession } from "next-auth/react";

import { getCameraCopy } from "@/features/camera-translation/messages";
import { CameraTranslationWorkspace } from "./CameraTranslationWorkspace";
import { WordbookWorkspace } from "./WordbookWorkspace";

/** 로그인 세션이 확인되면 요청한 카메라 또는 단어장 화면을 연다. 세션마다 하위 화면을 새로 만들어 이전 세션의 상태와 요청을 폐기한다. */
export function TranslationToolsSession({ view }: { view: "camera" | "wordbook" }) {
    const locale = useLocale();
    const { data: session, status } = useSession();
    const copy = getCameraCopy(locale);
    const sessionId = session?.loginSessionId;

    // 로그인 확인 전에는 세션에 속하는 화면을 마운트하지 않는다.
    if (status !== "authenticated" || !sessionId) {
        return <main className="mx-auto max-w-4xl px-5 pt-24">{status === "loading" ? copy.loading : copy.login}</main>;
    }

    // 세션 ID를 렌더 키에도 넣어서 계정이 바뀌면 기존 화면을 재사용하지 않는다.
    const Workspace =
        view === "camera" ? CameraTranslationWorkspace : WordbookWorkspace;
    return <Workspace key={sessionId} sessionId={sessionId} />;
}
