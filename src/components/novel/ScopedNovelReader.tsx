import NovelReaderView from "@/components/novel/NovelReaderView";
import { useNovelReaderController } from "@/hooks/novel/useNovelReaderController";
import { type NovelTargetLanguage, type NovelVoice } from "@/features/novel/translationLanguage";

// 같은 회차에서 음성만 변경하면 번역 조회를 다시 시작하지 않는다.
export function ScopedNovelReader({ platformCode, novelIdentifier, episodeIdentifier, targetLanguage, voice }: {
    platformCode: string;
    novelIdentifier: string;
    episodeIdentifier: string;
    targetLanguage: NovelTargetLanguage;
    voice: NovelVoice;
}) {
    const controller = useNovelReaderController(platformCode, novelIdentifier, episodeIdentifier, targetLanguage, voice);
    return <NovelReaderView controller={controller} />;
}
