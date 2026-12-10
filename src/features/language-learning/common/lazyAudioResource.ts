export interface LazyAudioSnapshot {
    readonly url: string | null;
    readonly loading: boolean;
    readonly failed: boolean;
}

interface LazyAudioResourceOptions {
    fetchBlob: () => Promise<Blob>;
    createObjectURL?: (blob: Blob) => string;
    revokeObjectURL?: (url: string) => void;
}

const EMPTY_SNAPSHOT: LazyAudioSnapshot = { url: null, loading: false, failed: false };

/**
 * コンポーネントごとの音声リソースを返す。呼び出し元は副作用内で有効化し、解除関数で URL を解放する。
 * load は同時取得を共有する。現行リクエストの失敗はスナップショットに記録する。
 */
export function createLazyAudioResource({
    fetchBlob,
    createObjectURL = (blob) => URL.createObjectURL(blob),
    revokeObjectURL = (url) => URL.revokeObjectURL(url),
}: LazyAudioResourceOptions) {
    let snapshot = EMPTY_SNAPSHOT;
    let active = false;
    let generation = 0;
    let pending: Promise<void> | null = null;
    const listeners = new Set<() => void>();

    const update = (next: LazyAudioSnapshot) => {
        snapshot = next;
        listeners.forEach((listener) => listener());
    };

    // 通信完了より先に世代を無効化し、外した画面に古い結果が反映されないようにする。
    const deactivate = () => {
        active = false;
        generation += 1;
        pending = null;
        const previousUrl = snapshot.url;
        snapshot = EMPTY_SNAPSHOT;
        if (previousUrl) revokeObjectURL(previousUrl);
        listeners.forEach((listener) => listener());
    };

    // 有効な画面だけが取得できる。URL がない間は進行中の Promise を共有する。
    const load = (): Promise<void> => {
        if (!active || snapshot.url) return Promise.resolve();
        if (pending) return pending;
        const requestGeneration = ++generation;
        const isCurrent = () => active && generation === requestGeneration;
        update({ url: null, loading: true, failed: false });

        // 取得関数が同期的に例外を送出しても、先に pending を記録して同じ失敗経路で扱う。
        pending = Promise.resolve()
            .then(() => isCurrent() ? fetchBlob() : null)
            .then((blob) => {
                if (!blob || !isCurrent()) return;
                const url = createObjectURL(blob);
                update({ url, loading: false, failed: false });
            })
            .catch(() => {
                if (isCurrent()) update({ url: null, loading: false, failed: true });
            })
            .finally(() => {
                if (isCurrent()) pending = null;
            });

        // 同じ世代の結果だけを処理し、取得待ちの呼び出し元に完了を共有する。
        return pending;
    };

    return {
        getSnapshot: () => snapshot,
        getServerSnapshot: () => EMPTY_SNAPSHOT,
        subscribe: (listener: () => void) => {
            listeners.add(listener);
            return () => { listeners.delete(listener); };
        },
        activate: () => {
            active = true;
            return deactivate;
        },
        load,
    };
}
