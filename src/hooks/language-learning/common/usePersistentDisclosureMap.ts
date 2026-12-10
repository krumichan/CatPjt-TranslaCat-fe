"use client";

import { resolveDisclosureState } from "@/features/language-learning/common/disclosureState";
import { useBrowserStorageValue } from "@/hooks/language-learning/common/useBrowserStorageValue";
import { useCallback, useMemo, useSyncExternalStore } from "react";

const MOBILE_QUERY = "(max-width: 767px)";

// ブラウザーで画面幅の境界通過を購読し、呼び出し元に解除関数を返す。
function subscribeToViewport(onStoreChange: () => void) {
    const media = window.matchMedia(MOBILE_QUERY);
    media.addEventListener("change", onStoreChange);
    return () => media.removeEventListener("change", onStoreChange);
}

function getMobileSnapshot() {
    return window.matchMedia(MOBILE_QUERY).matches;
}

function getServerMobileSnapshot() {
    return false;
}

/** 表示幅の既定値と保存値から開閉状態および更新関数を返す。更新した状態は指定キーに保存する。 */
export function usePersistentDisclosureMap<T extends string>({
    storageKey,
    desktopDefaults,
    mobileDefaults = desktopDefaults,
}: {
    storageKey: string;
    desktopDefaults: Record<T, boolean>;
    mobileDefaults?: Record<T, boolean>;
}) {
    // 保存値と表示幅を別々に購読してから、現在の画面に適した既定値を補う。
    const [raw, setStoredValue] = useBrowserStorageValue(storageKey);
    const isMobile = useSyncExternalStore(
        subscribeToViewport,
        getMobileSnapshot,
        getServerMobileSnapshot,
    );
    const defaults = isMobile ? mobileDefaults : desktopDefaults;
    const state = useMemo(() => resolveDisclosureState(defaults, raw), [defaults, raw]);

    const updateState = useCallback((update: (current: Record<T, boolean>) => Record<T, boolean>) => {
        setStoredValue((current) => {
            // ハッシュへの移動が hydration 後の購読更新より先に起きることがある。保存直前に実際の幅を読む。
            const currentDefaults = getMobileSnapshot() ? mobileDefaults : desktopDefaults;
            return JSON.stringify(update(resolveDisclosureState(currentDefaults, current)));
        });
    }, [desktopDefaults, mobileDefaults, setStoredValue]);

    const toggle = useCallback((key: T) => {
        updateState((current) => ({ ...current, [key]: !current[key] }));
    }, [updateState]);

    const setOpen = useCallback((key: T, open: boolean) => {
        updateState((current) => ({ ...current, [key]: open }));
    }, [updateState]);

    const setAll = useCallback((open: boolean) => {
        updateState((current) => Object.keys(current).reduce(
            (acc, key) => {
                acc[key as T] = open;
                return acc;
            },
            {} as Record<T, boolean>,
        ));
    }, [updateState]);

    // 個別と一括の更新関数を組み立てた後、現在値から一括操作の表示を決める。
    const allOpen = useMemo(
        () => Object.values(state).every(Boolean),
        [state],
    );

    return { state, toggle, setOpen, setAll, allOpen };
}
