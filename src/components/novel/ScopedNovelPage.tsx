import { useParams, useSearchParams } from "next/navigation";
import { useLocale } from "next-intl";
import { ListOrdered } from "lucide-react";
import { novelUiText } from "@/features/novel/uiText";
import { useEffect, useRef, useState } from "react";
import { NovelDetail, novelService } from "@/services/novelService";
import SpinLoader from "@/components/common/SpinLoader";
import ListPager from "@/components/common/ListPager";
import { useScrollLock } from "@/hooks/useScrollLock";
import { useSmoothNavigation } from "@/hooks/useSmoothNavigation";
import { NovelHeroCard } from "@/components/novel/NovelHeroCard";
import { EpisodeItem } from "@/components/novel/RawEpisodeItem";
import OverlayLoader from "@/components/common/OverlayLoader";
import { useQuery } from "@/hooks/useQuery";
import FullPageError from "@/components/common/FullPageError";
import { recentViewService } from "@/services/recentViewService";
import { RECENT_VIEW_TYPE } from "@/types/common";
import { useAppRouter } from "@/hooks/useAppRouter";
import { ROUTES, to } from "@/constants/routes";
import { withNovelTarget, type NovelTargetLanguage } from "@/features/novel/translationLanguage";

/** 확정한 계정과 번역 언어 범위에서 작품 상세와 회차 목록을 표시한다. */
export function ScopedNovelPage({ targetLanguage, ownerScope }: { targetLanguage: NovelTargetLanguage; ownerScope: string }) {
    // 1. Hooks & Router (환경 설정)
    const params = useParams();
    const searchParams = useSearchParams();
    const router = useAppRouter();
    const locale = useLocale();
    const labels = novelUiText(locale);

    // 2. Constants & Derived State (파생 데이터)
    const platformCode = params.platformCode as string;
    const novelIdentifier = params.identifier as string;
    const currentPage = Number(searchParams.get("page")) || 1;

    // 3. State Management (상태 관리)
    // 그룹 A: 데이터 상태
    const { data: novelDetail, isError, isLoading, mutate } = useQuery({
        keys: [platformCode, novelIdentifier, currentPage, targetLanguage, "novel-detail", ownerScope] as const,
        fetcher: (p, i, page, target) => novelService.getNovelDetail(p, i, page as number, target),
        enabled: Boolean(ownerScope),
    });

    const [cachedNovelInfo, setCachedNovelInfo] = useState<NovelDetail | null>(null);

    // 그룹 B: UI/UX 상태
    const prevPageRef = useRef(currentPage);

    const displayNovelInfo = novelDetail || cachedNovelInfo;
    const currentPageInfo = novelDetail?.pageInfo || cachedNovelInfo?.pageInfo;

    // 4. Interaction Hooks (스크롤 락 등)
    const { navigateWithScroll } = useSmoothNavigation();
    useScrollLock(isLoading && !cachedNovelInfo);

    if (novelDetail && novelDetail !== cachedNovelInfo) {
        // 1페이지거나 아직 캐시가 없을 때만 헤더용으로 저장
        if (!cachedNovelInfo || currentPage === 1) {
            setCachedNovelInfo(novelDetail);
        }
    }

    // 5. Side Effects (데이터 패칭 및 스크롤 제어)
    useEffect(() => {
        if (prevPageRef.current !== currentPage) {
            navigateWithScroll("episode-list");
            // 이동 후 현재 페이지를 다시 저장
            prevPageRef.current = currentPage;
        }
    }, [currentPage, navigateWithScroll]);

    // Depend on the actual title values rather than every new response object's
    // identity, while keeping platform/novel changes in the dependency list.
    const recentTitle = novelDetail?.title.rawJa;
    const recentTitleJa = novelDetail?.title.ja;
    const recentTitleKo = novelDetail?.title.ko;
    useEffect(() => {
        // 영어 조회는 BE가 검증한 원문으로 기록한다. ko의 기존 자동 기록만 유지해 중복 저장하지 않는다.
        if (targetLanguage === "en" || recentTitle === undefined || recentTitleJa === undefined || recentTitleKo === undefined) return;
        recentViewService.saveRecent(
            platformCode,
            RECENT_VIEW_TYPE.NOVEL,
            novelIdentifier,
            null,
            recentTitle,
            recentTitleJa,
            recentTitleKo ?? "",
            { targetLanguage },
        ).catch(err => {
            // 비동기로 처리하되, 실패 시 메인 흐름에 지장이 없게 합니다.
            console.error("Failed to save recent view history:", err);
        });
    }, [novelIdentifier, platformCode, recentTitle, recentTitleJa, recentTitleKo, targetLanguage]);

    // 6. Event Handlers
    const handlePageChange = (newPage: number) => {
        router.push(withNovelTarget(`${to(ROUTES.NOVEL_DETAIL, platformCode, novelIdentifier)}?page=${newPage}`, targetLanguage));
    };

    // 7. Error & Loading UI
    if (isError) {
        return (
            <FullPageError
                message={labels.detailError}
                onRetry={() => mutate()}
                onListPath="/"
            />
        );
    }

    return (
        <div className="mx-auto grid w-full max-w-6xl items-start gap-6 px-4 pt-24 pb-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-8 lg:px-8">
            {/* 1. 상단 카드 영역 */}
            <section className="relative min-h-50 min-w-0">
                <SpinLoader isLoading={isLoading && !displayNovelInfo} size="lg" />
                {displayNovelInfo && <NovelHeroCard novelInfo={displayNovelInfo} locale={locale} targetLanguage={targetLanguage} />}
            </section>

            {/* 2. 에피소드 리스트 영역 */}
            <section
                id="episode-list"
                className="relative flex min-h-60 min-w-0 scroll-mt-20 flex-col gap-4"
            >

                {/* 부분 로딩 인디케이터 */}
                <OverlayLoader isLoading={isLoading || !displayNovelInfo} blur={true} size="lg" />

                {/* 헤더 (타이틀) */}
                <h2 className="flex items-center gap-2 text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                    <ListOrdered size={21} className="text-indigo-700 dark:text-indigo-300" aria-hidden="true" />
                    {labels.episodes}
                </h2>

                {/* 실제 목록 */}
                <div className="grid divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-700 dark:bg-slate-900">
                    {!isLoading && displayNovelInfo?.episodes.length === 0 && (
                        <p role="status" className="px-5 py-8 text-center text-sm text-slate-600 dark:text-slate-300">{labels.emptyEpisodes}</p>
                    )}
                    {(novelDetail?.episodes || cachedNovelInfo?.episodes)?.map((episode) => (
                        <EpisodeItem
                            key={episode.identifier}
                            episode={episode}
                            locale={locale}
                            targetLanguage={targetLanguage}
                            onClick={() => router.push(withNovelTarget(to(ROUTES.EPISODE_VIEWER, platformCode, novelIdentifier, episode.identifier), targetLanguage))}
                        />
                    ))}
                </div>

                {/* 페이징 */}
                {currentPageInfo && (
                    <ListPager
                        pageInfo={currentPageInfo}
                        currentPage={currentPage}
                        onPageChange={handlePageChange}
                    />
                )}
            </section>
        </div>
    );
}
