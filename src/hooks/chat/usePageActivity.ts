"use client";

import { useCallback, useEffect, useState } from "react";

const getCurrentPageActivity = () =>
    typeof document !== "undefined" &&
    document.visibilityState === "visible" &&
    document.hasFocus();

/**
 * ページが表示され、かつフォーカスを持つ場合に `true` を返す。
 * 表示状態とフォーカスの変化を購読し、アンマウント時に購読を解除する。
 */
export function usePageActivity() {
    const [isPageActive, setIsPageActive] = useState(
        getCurrentPageActivity,
    );

    const refreshPageActivity = useCallback(() => {
        setIsPageActive(getCurrentPageActivity());
    }, []);


    // 表示とフォーカスは独立に変化するため、どちらが変わっても同じ判定で更新する。
    useEffect(() => {
        document.addEventListener("visibilitychange", refreshPageActivity);
        window.addEventListener("focus", refreshPageActivity);
        window.addEventListener("blur", refreshPageActivity);

        return () => {
            document.removeEventListener(
                "visibilitychange",
                refreshPageActivity,
            );
            window.removeEventListener("focus", refreshPageActivity);
            window.removeEventListener("blur", refreshPageActivity);
        };
    }, [refreshPageActivity]);

    return isPageActive;
}
