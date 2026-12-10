"use client";

import { useCallback, useRef, useState } from "react";
import type { SupportReply } from "@/types/support";

/** 답글 본문과 부모 답변, 입력창 참조 및 초기화 동작을 반환한다. 부모를 선택하면 작성 입력으로 초점을 옮긴다. */
export function useSupportReplyComposer() {
    const [content, setContent] = useState("");
    const [parent, setParent] = useState<SupportReply | null>(null);
    const inputRef = useRef<HTMLTextAreaElement | null>(null);

    const setInputElement = useCallback((element: HTMLTextAreaElement | null) => {
        inputRef.current = element;
    }, []);

    const selectParent = (reply: SupportReply) => {
        setParent(reply);
        inputRef.current?.focus();
    };

    // 본문과 부모 선택을 함께 비워 다음 답글이 이전 스레드에 연결되지 않게 한다.
    const reset = () => {
        setContent("");
        setParent(null);
    };

    return { content, setContent, parent, setParent, setInputElement, selectParent, reset };
}
