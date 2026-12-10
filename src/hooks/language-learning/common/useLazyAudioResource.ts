"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";

import { createLazyAudioResource } from "@/features/language-learning/common/lazyAudioResource";

interface UseLazyAudioResourceOptions {
    resourceId: number;
    fetcher: (resourceId: number) => Promise<Blob>;
    enabled?: boolean;
}

/**
 * ID ごとの音声取得状態と load を返す。enabled の間だけ取得でき、ID 変更や解除時にオブジェクト URL を解放する。
 * 取得失敗はスナップショットで確認できる。
 */
export function useLazyAudioResource({ resourceId, fetcher, enabled = true }: UseLazyAudioResourceOptions) {
    const resource = useMemo(
        () => createLazyAudioResource({ fetchBlob: () => fetcher(resourceId) }),
        [fetcher, resourceId],
    );

    const snapshot = useSyncExternalStore(
        resource.subscribe,
        resource.getSnapshot,
        resource.getServerSnapshot
    );

    // 購読と描画を準備した後に有効化し、依存値が変わる際は以前のリソースを停止する。
    useEffect(() => {
        if (!enabled) return;
        return resource.activate();
    }, [enabled, resource]);

    return { ...snapshot, load: resource.load };
}
