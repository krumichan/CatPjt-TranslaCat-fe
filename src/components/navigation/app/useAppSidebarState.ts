"use client";

import { useCallback, useSyncExternalStore } from "react";

const STORAGE_KEY = "translacat:app-sidebar-collapsed";
const CHANGE_EVENT = "translacat:app-sidebar-change";

function getSnapshot() {
    return (
        window.localStorage.getItem(STORAGE_KEY) === "true"
    );
}

function getServerSnapshot() {
    return false;
}

// 同じ文書と他のタブの更新を購読し、呼び出し元へ解除関数を返す。
function subscribe(onStoreChange: () => void) {
    const handleStorage = (event: StorageEvent) => {
        if (event.key === STORAGE_KEY) {
            onStoreChange();
        }
    };

    const handleLocalChange = () => {
        onStoreChange();
    };


    // 保存イベントと同じタブから送る通知を別々に登録する。
    window.addEventListener("storage", handleStorage);
    window.addEventListener(CHANGE_EVENT, handleLocalChange);

    return () => {
        window.removeEventListener("storage", handleStorage);
        window.removeEventListener(
            CHANGE_EVENT,
            handleLocalChange,
        );
    };
}

/** 保存されたサイドバー状態と開閉操作を返す。サーバーは開いた初期値を使い、ブラウザーで実際の保存値に同期する。 */
export function useAppSidebarState() {
    const isCollapsed = useSyncExternalStore(
        subscribe,
        getSnapshot,
        getServerSnapshot,
    );

    // 現在値の通知は保存後に行い、同じページの購読者が新しい値を読み取れるようにする。
    const setCollapsed = useCallback((collapsed: boolean) => {
        window.localStorage.setItem(
            STORAGE_KEY,
            String(collapsed),
        );
        window.dispatchEvent(new Event(CHANGE_EVENT));
    }, []);

    const toggleCollapsed = useCallback(() => {
        setCollapsed(!getSnapshot());
    }, [setCollapsed]);

    return {
        isCollapsed,
        setCollapsed,
        toggleCollapsed,
    };
}
