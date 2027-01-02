"use client";

import { ServiceHeading } from "@/components/service-select/ServiceHeading";
import { AppSidebarRecentHistory } from "@/components/navigation/app/AppSidebarRecentHistory";
import { useSession } from "next-auth/react";
import React, { useEffect, useRef, useState } from "react";
import { Platform } from "@/types/platform";
import { useTranslations } from "next-intl";
import { platformService } from "@/services/platformService";
import { Genre, genreService } from "@/services/genreService";
import { useLocalizedName } from "@/hooks/useLocalizedName";
import { Choice } from "@/components/common/Choice";
import { Link } from "@/navigation";
import SearchForm from "@/components/common/SearchForm";
import TagCloud from "@/components/common/TagCloud";
import { scrollToTop } from "@/utils/scroll";
import { ROUTES, to } from "@/constants/routes";
import { useAppRouter } from "@/hooks/useAppRouter";

/** 소설 플랫폼을 읽어 사용자 선택에 맞는 장르와 검색 진입을 제공한다. */
export default function PlatformSelectPage() {
    // 1. Hooks & Router (환경 설정)
    const router = useAppRouter();
    const ln = useLocalizedName();
    const t = useTranslations('Platform');

    const navigation = useTranslations("Navigation");
    const { data: session } = useSession();

    // 3. State Management (상태 관리)
    // 그룹 A: 데이터 상태
    const [platforms, setPlatforms] = useState<Platform[]>([]);
    const [genres, setGenres] = useState<Genre[]>([]);
    const [selectedPlatform, setSelectedPlatform] = useState<Platform | null>(null);

    // 그룹 B: UI/UX 상태
    const [isLoading, setIsLoading] = useState(true);
    const [isGenreLoading, setIsGenreLoading] = useState(false);

    // 4. Refs (참조) - 상태 아래, 이펙트 위에 배치
    const sectionRef = useRef<HTMLDivElement>(null);
    const topRef = useRef<HTMLDivElement>(null);

    // 최초 화면에서는 플랫폼만 읽는다. 장르는 실제로 플랫폼을 선택한 뒤 요청한다.
    useEffect(() => {
        const fetchPlatforms = async () => {
            try {
                const data = await platformService.getPlatforms();
                setPlatforms(data);
            } catch (error) {
                console.error("Platform fetch error:", error);
            } finally {
                setIsLoading(false);
            }
        };
        fetchPlatforms();
    }, []);

    /** 선택한 플랫폼의 장르를 불러온다. 플랫폼이 바뀌면 기존 장르를 지우고 새 목록이 표시된 뒤 스크롤한다. */
    const handlePlatformSelect = async (platform: Platform) => {
        const isNew = selectedPlatform?.id !== platform.id;
        setSelectedPlatform(platform);

        if (isNew) {
            setIsGenreLoading(true);
            setGenres([]);

            try {
                const data = await genreService.getGenres(platform.code);
                setGenres(data);

                // 잠깐의 렌더링 시간 제공.
                setTimeout(() => {
                    if (sectionRef.current) {
                        sectionRef.current.scrollIntoView({
                            behavior: "smooth",
                            block: "start"
                        });
                    }
                }, 150);
            } catch (error) {
                console.error("Genre fetch error:", error);
            } finally {
                setIsGenreLoading(false);
            }
        }
    };

    /** 선택된 플랫폼과 공백을 정리한 검색어로 첫 결과 페이지를 연다. 둘 중 하나라도 비어 있으면 이동하지 않는다. */
    const handleSearch = (query: string) => {
        if (!query.trim() || !selectedPlatform) return;

        const code = selectedPlatform.code.toLowerCase();
        // 제목의 &·#·?도 검색어 안에 유지하고 URL 필터로 해석하지 않는다.
        const search = new URLSearchParams({ keyword: query.trim(), page: "1" });
        router.push(`${to(ROUTES.NOVEL_SEARCH, code)}?${search}`);
    };

    return (
        <div ref={topRef} className="tc-workspace b-novel flex min-h-screen flex-col gap-4">
            <ServiceHeading art="t-night" title={t('title')} description={t('subTitle')} />
            <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(220px,1fr)]">
                <section className="tc-panel flex min-w-0 flex-col gap-4 p-5">
                    <label htmlFor="novel-platform" className="font-bold">{t("title")}</label>
                    <Choice id="novel-platform" value={selectedPlatform?.code ?? ""}
                        className="w-full min-w-0 rounded-xl border px-3 py-3"
                        disabled={isLoading || !platforms.length} aria-busy={isLoading}
                        onChange={(event) => {
                            const platform = platforms.find(({ code }) => code === event.target.value);
                            if (platform) void handlePlatformSelect(platform);
                        }}>
                        <option disabled value="">{t("subTitle")}</option>
                        {platforms.map((platform) => (
                            <option key={platform.id} value={platform.code}>{ln(platform)}</option>
                        ))}
                    </Choice>
                    {session?.user?.role === "ADMIN" && (
                        <Link href="/settings/novel" className="tc-btn b-small self-start">{navigation("settings")}</Link>
                    )}
                </section>
                {session?.user?.role === "ADMIN" && (
                    <aside className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-[#192c3f]">
                        <h2 className="mb-3 font-bold">{navigation("sections.recentActivity")}</h2>
                        <AppSidebarRecentHistory key={session.loginSessionId ?? session.user.publicId} />
                    </aside>
                )}
            </div>

            <div
                ref={sectionRef}
                className={`w-full max-w-4xl flex flex-col gap-10 items-center self-center py-6 transition-opacity motion-reduce:transition-none ${selectedPlatform ? "opacity-100 translate-y-0" : "hidden"
                    }`}
            >
                {selectedPlatform && (
                    <>
                        <div className="h-px w-full bg-linear-to-r from-transparent via-black/10 dark:via-white/20 to-transparent" />

                        <SearchForm
                            title={`${ln(selectedPlatform)} ${t('searchSuffix')}`}
                            placeholder={t('searchPlaceholder')}
                            buttonText={t('search')}
                            onSearch={handleSearch}
                        />

                        <TagCloud
                            title={t('genreTitle')}
                            items={genres.map(g => ({ ...g, name: ln(g) }))}
                            isLoading={isGenreLoading}
                            onItemClick={(genre) => {
                                if (selectedPlatform) {
                                    router.push(to(ROUTES.NOVEL_GENRE, selectedPlatform.code, genre.identifier));
                                }
                            }}
                        />

                        <button
                            onClick={() => {
                                scrollToTop();
                                setTimeout(() => {
                                    setSelectedPlatform(null);
                                    setGenres([]);
                                }, 400);
                            }}
                            className="mt-10 px-6 py-3 rounded-full bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10 text-gray-600 dark:text-gray-400 hover:text-black dark:hover:text-white hover:bg-black/10 dark:hover:bg-white/10 transition-all flex items-center gap-2"
                        >
                            ↑ {t('backToTop')}
                        </button>
                    </>
                )}
            </div>
        </div>
    );
}
