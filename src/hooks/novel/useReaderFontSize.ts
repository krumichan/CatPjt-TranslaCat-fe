"use client";

import { useState, useSyncExternalStore } from "react";
import { parseFontSize } from "@/features/novel/readerModel";

const readFont = () => {
    try { return parseFontSize(localStorage.getItem("reader_font_size")); } catch { return 18; }
};
const subscribe = (listener: () => void) => {
    window.addEventListener("storage", listener);
    return () => window.removeEventListener("storage", listener);
};

/** 낭독기 글꼴 크기와 변경 함수를 반환한다. 저장소를 사용할 수 없으면 이번 화면에서 바꾼 크기를 유지한다. */
export function useReaderFontSize() {
    // SSR은 기본값으로 렌더링하고 hydration 뒤 브라우저 저장소를 구독한다.
    const stored = useSyncExternalStore(subscribe, readFont, () => 18);
    const [sessionValue, setSessionValue] = useState<number | null>(null);
    const fontSize = sessionValue ?? stored;

    // 사용자 계산 결과를 유효한 크기로 제한한 뒤 저장을 시도하고, 이번 화면에도 같은 값으로 반영한다.
    const changeFont = (update: (previous: number) => number) => {
        const next = parseFontSize(String(update(fontSize)));
        try { localStorage.setItem("reader_font_size", String(next)); } catch { /* 저장소 제한 시 현재 세션 값 유지 */ }
        setSessionValue(next);
    };
    return { fontSize, changeFont };
}
