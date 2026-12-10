"use client";

import { useMemo, useSyncExternalStore } from "react";

import {
    createBrowserStorageStore,
    getServerStorageSnapshot,
} from "@/features/language-learning/common/browserStorageStore";

/** 指定キーの現在値と更新関数を返す。null キーでは保存せず、SSR と最初の描画では空のスナップショットを使う。 */
export function useBrowserStorageValue(storageKey: string | null) {
    const store = useMemo(() => createBrowserStorageStore(storageKey), [storageKey]);

    // キーごとのストアを作ってから React に購読させ、キー変更時だけ購読先を差し替える。
    const value = useSyncExternalStore(
        store.subscribe,
        store.getSnapshot,
        getServerStorageSnapshot,
    );

    return [value, store.setValue] as const;
}
