"use client";

import { useSession } from "next-auth/react";
import useSWR from "swr";
import { legacyVoiceCatalog, parseVoiceCatalog } from "@/features/novel/translationLanguage";
import { novelRequest } from "@/services/novel/novelReaderService";

// 목록 로딩으로 본문 표시나 기존 서버의 읽기 경로를 막지 않는다.
async function fetchVoiceCatalog() {
    const raw = await novelRequest("/novel/voices", AbortSignal.timeout(5000));
    return parseVoiceCatalog(raw);
}

/** 같은 계정의 설정과 낭독에서 소설 서비스의 지원 음성·언어·별칭을 공유한다. */
export function useNovelVoiceCatalog(enabled: boolean) {
    const { data } = useSession();
    const active = enabled && data?.user?.role === "ADMIN"
        && process.env.NEXT_PUBLIC_NOVEL_VOICE_CATALOG_ENABLED === "true";
    const { data: catalog } = useSWR(
        active ? ["novel-voice-catalog", data?.user.publicId] : null,
        fetchVoiceCatalog,
        { revalidateOnFocus: false, shouldRetryOnError: false, dedupingInterval: 60_000 },
    );
    return catalog ?? legacyVoiceCatalog;
}
