"use client";

import { useSession } from "next-auth/react";
import { useEffect, useMemo, useSyncExternalStore } from "react";

import { isNavigationItemActive, serviceItems } from "@/components/navigation/app/appNavigationConfig";
import { isTerminalAuthError } from "@/lib/authError";
import { usePathname } from "@/navigation";
import { decodeHome, type HomePreferences } from "./homeModel";

const eventName = "tc:home-change";
const serverSnapshot = () => null;

/** 같은 탭의 설정 변경과 다른 탭에서 저장한 변경을 모두 구독한다. */
function subscribe(notify: () => void) {
    window.addEventListener(eventName, notify);
    window.addEventListener("storage", notify);
    return () => {
        window.removeEventListener(eventName, notify);
        window.removeEventListener("storage", notify);
    };
}

/** 저장소 사용을 거절한 브라우저에서는 공유 키나 다른 사용자의 값을 읽지 않는다. */
function read(key: string | null) {
    try {
        return key && window.localStorage.getItem(key);
    } catch {
        return null;
    }
}

/** 한 계정의 변경 필드만 덮어쓰며 기록할 수 없을 때는 호출자에게 알린다. */
function save(key: string | null, patch: Partial<HomePreferences>) {
    if (!key) return false;
    try {
        const current = decodeHome(read(key));
        window.localStorage.setItem(key, JSON.stringify({ ...current, ...patch }));
        window.dispatchEvent(new Event(eventName));
        return true;
    } catch {
        return false;
    }
}

/** 현재 권한과 기능 플래그를 매번 대조해 설정에 남은 숨김 서비스도 제외한다. */
export function useHome() {
    const { data, status } = useSession();
    const user = status === "authenticated" && !isTerminalAuthError(data?.error) ? data?.user : null;
    const key = user?.publicId ? `tc:home:1:${user.publicId}` : null;
    const raw = useSyncExternalStore(subscribe, () => read(key), serverSnapshot);
    const prefs = useMemo(() => decodeHome(raw), [raw]);
    const items = serviceItems.filter((item) => !item.adminOnly || user?.role === "ADMIN");

    return {
        key,
        displayName: user?.name?.trim(),
        items,
        prefs,
        order: prefs.order.filter((id) => items.some((item) => item.key === id)),
        update: (patch: Partial<HomePreferences>) => save(key, patch),
    };
}

/** 최근 활동에는 공개된 메뉴 키 세 개만 기록한다. 경로 인수와 사용자 본문은 저장하지 않는다. */
export function useServiceHistory() {
    const path = usePathname();
    const { key, items } = useHome();
    const current = items.find((item) => isNavigationItemActive(path, item))?.key;

    useEffect(() => {
        if (!key || !current || current === "home") return;
        const { recent } = decodeHome(read(key));
        if (recent[0] !== current) {
            save(key, { recent: [current, ...recent.filter((id) => id !== current)].slice(0, 3) });
        }
    }, [current, key]);
}
