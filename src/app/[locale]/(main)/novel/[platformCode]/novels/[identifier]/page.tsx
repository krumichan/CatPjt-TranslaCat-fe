"use client";

import { useParams, useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { ScopedNovelPage } from "@/components/novel/ScopedNovelPage";
import { useNovelPreferences } from "@/hooks/novel/useNovelPreferences";
import { supportsNovelTranslation } from "@/features/novel/translationLanguage";

export default function NovelPage() {
    const params = useParams();
    const query = useSearchParams();
    const { data: session } = useSession();
    const preferences = useNovelPreferences(query.get("novelTarget"));
    if (!preferences.ready) return null;
    const targetLanguage = supportsNovelTranslation(String(params.platformCode)) ? preferences.targetLanguage : "ko";
    const ownerScope = session?.user.publicId ?? session?.user.email ?? "";
    // 목차 페이지 캐시는 같은 작품·계정·번역 언어 안에서만 이어간다.
    const scope = `${params.platformCode}:${params.identifier}:${targetLanguage}:${ownerScope}`;
    return <ScopedNovelPage key={scope} targetLanguage={targetLanguage} ownerScope={ownerScope} />;
}
