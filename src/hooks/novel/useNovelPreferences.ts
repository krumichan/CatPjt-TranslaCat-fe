"use client";

import { useSyncExternalStore } from "react";
import { useSession } from "next-auth/react";
import { useNovelVoiceCatalog } from "@/hooks/novel/useNovelVoiceCatalog";
import type { NovelCatalogOrder } from "@/types/novel/catalog";
import { novelTargetLanguage, novelVoice, type NovelTargetLanguage, type NovelVoice } from "@/features/novel/translationLanguage";

const changed = "novel-preferences-changed";
const inMemory = new Map<string, string>();

/** 같은 탭과 다른 탭의 설정 변경을 받는다. 반환된 정리 함수로 두 리스너를 모두 해제한다. */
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

/** 현재 계정의 번역 언어·목록 순서·목소리와 변경 함수를 반환한다.
 * 저장값이 없는 번역 언어·정렬은 공유 링크를 사용하고, 브라우저 저장소의 초기 조회가 끝날 때까지 ready는 false다.
 */
export function useNovelPreferences(linkTarget?: string | null, linkOrder?: string | null, withVoices = false) {
    const { data, status } = useSession();
    const voiceCatalog = useNovelVoiceCatalog(withVoices);
    const scope = data?.user.publicId || "local";
    const languageKey = `translacat.novel.${scope}.language`;
    const orderKey = `translacat.novel.${scope}.catalogOrder`;
    const voiceKey = `translacat.novel.${scope}.voice`;

    // 계정별 키를 먼저 만든 뒤 키마다 구독해 서버 렌더 기본값과 실제 저장소의 빈 값을 구분한다.
    const savedLanguage = useSyncExternalStore<string | null | undefined>(subscribe, () => read(languageKey), () => undefined);
    const savedOrder = useSyncExternalStore<string | null | undefined>(subscribe, () => read(orderKey), () => undefined);
    const savedVoice = useSyncExternalStore<string | null | undefined>(subscribe, () => read(voiceKey), () => undefined);

    const catalogOrder: NovelCatalogOrder = (savedOrder ?? linkOrder) === "source" ? "source" : "arrival";

    return {
        ready:
            status !== "loading" &&
            savedLanguage !== undefined &&
            savedOrder !== undefined &&
            savedVoice !== undefined,
        targetLanguage: novelTargetLanguage(savedLanguage ?? linkTarget),
        voice: novelVoice(savedVoice, voiceCatalog),
        voiceCatalog,
        catalogOrder,
        setTargetLanguage: (value: NovelTargetLanguage) => write(languageKey, value),
        setVoice: (value: NovelVoice) => write(voiceKey, value),
        setCatalogOrder: (value: NovelCatalogOrder) => write(orderKey, value),
    };
}
