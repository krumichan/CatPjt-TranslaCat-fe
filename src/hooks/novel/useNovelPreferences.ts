"use client";

import { useSyncExternalStore } from "react";
import { useSession } from "next-auth/react";
import type { NovelCatalogOrder } from "@/types/novel/catalog";
import { novelTargetLanguage, novelVoice, type NovelTargetLanguage, type NovelVoice } from "@/features/novel/translationLanguage";

const changed = "novel-preferences-changed";
const inMemory = new Map<string, string>();

// 현재 탭과 다른 탭에서 변경된 브라우저 설정을 함께 받는다.
function subscribe(notify: () => void) {
    window.addEventListener(changed, notify);
    window.addEventListener("storage", notify);
    return () => {
        window.removeEventListener(changed, notify);
        window.removeEventListener("storage", notify);
    };
}

// 브라우저 저장소가 제한되어 있으면 현재 탭의 변경을 유지한다.
function read(key: string) {
    try {
        return window.localStorage.getItem(key);
    } catch {
        return inMemory.get(key) ?? null;
    }
}

// 사용자가 변경한 항목만 저장하고 현재 탭에도 변경을 알린다.
function write(key: string, value: string) {
    try {
        window.localStorage.setItem(key, value);
    } catch {
        inMemory.set(key, value);
    }
    window.dispatchEvent(new Event(changed));
}

/** 계정별 소설 설정을 저장한다. 저장된 값이 없는 항목은 기존 공유 링크를 읽을 수 있다. */
export function useNovelPreferences(linkTarget?: string | null, linkOrder?: string | null) {
    const { data, status } = useSession();
    const scope = data?.user.publicId || "local";
    const languageKey = `translacat.novel.${scope}.language`;
    const orderKey = `translacat.novel.${scope}.catalogOrder`;
    const voiceKey = `translacat.novel.${scope}.voice`;
    const savedLanguage = useSyncExternalStore<string | null | undefined>(subscribe, () => read(languageKey), () => undefined);
    const savedOrder = useSyncExternalStore<string | null | undefined>(subscribe, () => read(orderKey), () => undefined);
    const savedVoice = useSyncExternalStore<string | null | undefined>(subscribe, () => read(voiceKey), () => undefined);

    const catalogOrder: NovelCatalogOrder = (savedOrder ?? linkOrder) === "source" ? "source" : "arrival";

    return {
        ready: status !== "loading" && savedLanguage !== undefined && savedOrder !== undefined && savedVoice !== undefined,
        targetLanguage: novelTargetLanguage(savedLanguage ?? linkTarget),
        voice: novelVoice(savedVoice),
        catalogOrder,
        setTargetLanguage: (value: NovelTargetLanguage) => write(languageKey, value),
        setVoice: (value: NovelVoice) => write(voiceKey, value),
        setCatalogOrder: (value: NovelCatalogOrder) => write(orderKey, value),
    };
}
