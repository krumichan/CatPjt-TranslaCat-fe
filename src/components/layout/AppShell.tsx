"use client";

import { MobileDock } from "@/components/service-select/MobileDock";
import {
    useCallback,
    useEffect,
    useState,
} from "react";

import { useServiceHistory } from "@/components/service-select/useHome";
import { SCREEN_PATH } from "@/features/screen-translation/model";
import Header from "@/components/layout/Header";
import { AppMobileNavigationDrawer } from "@/components/navigation/app/AppMobileNavigationDrawer";
import { AppSidebar } from "@/components/navigation/app/AppSidebar";
import { useAppSidebarState } from "@/components/navigation/app/useAppSidebarState";
import { usePathname } from "@/navigation";
import { UrgentNoticeGate } from "@/components/support/UrgentNoticeGate";

interface AppShellProps {
    children: React.ReactNode;
}

/** 경로에 따라 로그인 화면과 공통 탐색 영역을 배치한다. */
export default function AppShell({
    children,
}: AppShellProps) {
    // 현재 경로로 공통 탐색 표시와 채팅방의 스크롤 범위를 결정한다.
    useServiceHistory();
    const pathname = usePathname();
    const screenDocument = pathname === SCREEN_PATH;
    const [initialScreenDocument] = useState(screenDocument);

    // 헤더, 뒤로 가기 등 클라이언트 라우팅이 격리 경계를 넘은 경우에도 문서 정책을 교체한다.
    useEffect(() => {
        if (initialScreenDocument !== screenDocument) window.location.reload();
    }, [initialScreenDocument, screenDocument]);

    const isLoginPage = pathname === "/login";
    const isChatRoomPage = /^\/chat\/rooms\/[^/]+\/?$/.test(pathname);

    // 모바일 메뉴와 데스크톱 사이드바의 표시 상태를 관리한다.
    const [isMobileNavigationOpen, setMobileNavigationOpen] =
        useState(false);

    const {
        isCollapsed,
        toggleCollapsed,
    } = useAppSidebarState();

    const openMobileNavigation = useCallback(() => {
        setMobileNavigationOpen(true);
    }, []);

    const closeMobileNavigation = useCallback(() => {
        setMobileNavigationOpen(false);
    }, []);

    // 로그인 화면에는 배경과 본문, 하단 포털을 제공한다.
    if (isLoginPage) {
        return (
            <div className="relative flex h-screen w-full flex-col overflow-hidden">
                <div className="fixed inset-0 z-0 bg-slate-50 dark:bg-slate-950" />

                <main className="relative z-10 flex-1 overflow-y-auto overflow-x-hidden">
                    {children}
                </main>

                <div
                    id="bottom-ui-portal"
                    className="pointer-events-none fixed bottom-0 left-0 right-0 z-120"
                />
            </div>
        );
    }

    return (
        <div
            className="tc-app relative flex h-dvh w-full flex-col overflow-hidden"
        >
            <div className="fixed inset-0 z-0 bg-slate-50 dark:bg-slate-950" />

            <Header
                isMobileNavigationOpen={
                    isMobileNavigationOpen
                }
                onOpenMobileNavigation={openMobileNavigation}
            />

            <AppSidebar
                isCollapsed={isCollapsed}
                onToggle={toggleCollapsed}
            />

            <AppMobileNavigationDrawer
                isOpen={isMobileNavigationOpen}
                onClose={closeMobileNavigation}
            />

            <UrgentNoticeGate />

            <main
                className={`relative z-10 min-h-0 flex-1 overflow-x-hidden transition-[margin] duration-200 motion-reduce:transition-none ${
                    isChatRoomPage ? "overflow-y-hidden" : "overflow-y-auto"
                } ${
                    isCollapsed
                        ? "lg:ml-18"
                        : "lg:ml-64"
                }`}
            >
                {/* 채팅방은 메시지 목록만 스크롤한다. transform은 내부 고정 요소의 기준을 바꾼다. */}
                <div
                    className={
                        isChatRoomPage
                            ? "h-full min-h-0 overflow-hidden"
                            : "min-h-full transition-transform duration-300 ease-in-out"
                    }
                    style={
                        isChatRoomPage
                            ? undefined
                            : {
                                  transform:
                                      "translateY(var(--content-move, 0px))",
                              }
                    }
                >
                    {children}
                    {!isMobileNavigationOpen && <MobileDock />}
                </div>
            </main>

            {/* 소설 하단 바만 일반 흐름에 넣어 안전 영역과 확대된 조작부 높이까지 본문에서 제외한다. */}
            <div
                id="bottom-ui-portal"
                className={`pointer-events-none fixed bottom-0 right-0 z-120 has-[[data-novel-dock]]:static has-[[data-novel-dock]]:shrink-0 transition-[left,margin] duration-200 motion-reduce:transition-none ${
                    isCollapsed
                        ? "left-0 lg:left-18 lg:has-[[data-novel-dock]]:ml-18"
                        : "left-0 lg:left-64 lg:has-[[data-novel-dock]]:ml-64"
                }`}
            />
        </div>
    );
}
