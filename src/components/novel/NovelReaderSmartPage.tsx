"use client";

import NovelLoadingPanels from "@/components/novel/NovelLoadingPanels";
import { useLocale } from "next-intl";
import { readerLabels } from "@/features/novel/readerLabels";
import { useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { useNovelPreferences } from "@/hooks/novel/useNovelPreferences";
import { supportsNovelTranslation } from "@/features/novel/translationLanguage";
import { ScopedNovelReader } from "./ScopedNovelReader";

/** 저장된 언어를 확인한 뒤 해당 회차의 읽기 요청을 시작한다. */
export default function NovelReaderSmartPage({ platformCode, novelIdentifier, episodeIdentifier }: { platformCode: string; novelIdentifier: string; episodeIdentifier: string }) {
    const query = useSearchParams();
    const { data: session } = useSession();
    const preferences = useNovelPreferences(query.get("novelTarget"), undefined, true);
    const locale = useLocale();
    if (!preferences.ready) {
        return <main className="mx-auto w-full max-w-4xl px-4 pt-24 pb-40">
            <NovelLoadingPanels label={readerLabels(locale).loading} variant="reader" />
        </main>;
    }
    const targetLanguage = supportsNovelTranslation(platformCode) ? preferences.targetLanguage : "ko";
    // 언어·계정 변경 시 이전 본문과 음성 캐시를 새 화면이 한 프레임도 이어받지 않는다.
    const scope = `${platformCode}:${novelIdentifier}:${episodeIdentifier}:${targetLanguage}:${session?.user.publicId ?? session?.user.email ?? ""}`;
    return <ScopedNovelReader key={scope} platformCode={platformCode} novelIdentifier={novelIdentifier} episodeIdentifier={episodeIdentifier} targetLanguage={targetLanguage} voice={preferences.voice} />;
}
