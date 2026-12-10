"use client";

import { createPortal } from "react-dom";
import { useLegacyNovelReaderController } from "@/hooks/novel/useLegacyNovelReaderController";
import EpisodeHeader from "@/components/episode/EpisodeHeader";
import EpisodeViewer from "@/components/episode/EpisodeViewer";
import ReaderPager from "@/components/reader/ReaderPager";
import OverlayLoader from "@/components/common/OverlayLoader";
import FullPageError from "@/components/common/FullPageError";
import { paths } from "@/utils/pathProvider";

/** 기존 플랫폼의 회차 본문과 이동 메뉴를 렌더링한다. 오류가 나면 같은 회차를 다시 읽거나 목차로 이동할 수 있다. */
export default function LegacyNovelReaderSmartPage({ platformCode, novelIdentifier, episodeIdentifier }: { platformCode: string; novelIdentifier: string; episodeIdentifier: string }) {
    const c = useLegacyNovelReaderController(platformCode, novelIdentifier, episodeIdentifier);

    // 실패 상태는 본문과 하단 메뉴를 그리기 전에 처리한다. 정상 메뉴는 본문과 포털이 모두 준비된 뒤 표시한다.
    if (c.isError) return <FullPageError message="Failed to load episode. Please check your connection." onRetry={() => void c.mutate()} onListPath={paths.novelDetail(platformCode, novelIdentifier)} />;
    return <>
        <div {...c.menu.menuHandlers} style={c.menu.containerStyle} className="min-h-screen w-full bg-white dark:bg-zinc-950 text-[#2D2D2D] dark:text-zinc-200">
            <OverlayLoader isLoading={c.isLoading} size="lg" containerClassName="fixed inset-0 flex items-center justify-center" />
            <div className="flex flex-col items-center">
                {!c.isLoading && c.data && <main className={c.menu.mainClassName}>
                    <EpisodeHeader episodeIdentifier={episodeIdentifier} title={c.data.title} ln={c.ln} />
                    <EpisodeViewer contents={c.data.contents} fontSize={c.fontSize} ln={c.ln} />
                </main>}
            </div>
        </div>
        {!c.isLoading && c.data && c.menu.portalElement && createPortal(<ReaderPager
            prevIdentifier={c.data.pagerInfo?.prevIdentifier ?? null} nextIdentifier={c.data.pagerInfo?.nextIdentifier ?? null}
            isVisible={c.menu.isMenuVisible} onPrev={c.onPrev} onNext={c.onNext} onList={c.onList}
            onRegisterSuccess={c.onRegisterSuccess} fontSize={c.fontSize} setFontSize={c.changeFont} />, c.menu.portalElement)}
    </>;
}
