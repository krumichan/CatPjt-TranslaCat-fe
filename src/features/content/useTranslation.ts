import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { AUTH_SIGN_OUT_STARTED_EVENT, AUTH_UNAUTHORIZED_EVENT } from "@/lib/authEvents";
import { translate } from "@/services/content/translate";
import type { Copy } from "./messages";
import { mergeSegment, planText, type Draft, type Result } from "./model";

type Ticket = { controller: AbortController; index?: number };
type Pause = { seconds: number; until: number };

// 같은 화면에서 수정 후 되돌린 미결 요청도 본문 사본 없이 식별한다.
async function identity(draft: Draft) {
    const data = new TextEncoder().encode(JSON.stringify(draft));
    return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", data))).join(".");
}

/** 한 로그인 세션의 편집 판과 실행 권한을 관리한다. 서버의 미결 상태는 직접 해제하지 않는다. */
export function useTranslation(owner: string, locale: string) {
    const [draft, setDraft] = useState<Draft>({
        text: "", sourceLanguage: "auto", style: "natural",
        targetLanguage: locale === "ja" || locale === "en" ? locale : "ko",
    });
    const [result, setResult] = useState<Result | null>(null);
    const [notice, setNotice] = useState<keyof Copy | null>(null);
    const [busy, setBusy] = useState(false);
    const [pause, setPause] = useState<Pause | null>(null);
    const [blocked, setBlocked] = useState(false);
    const [active, setActive] = useState(-1);
    const current = useRef<Ticket | null>(null);
    const uncertain = useRef(new Set<string>());
    const plan = useMemo(() => planText(draft.text), [draft.text]);
    const invalid = draft.sourceLanguage === draft.targetLanguage ? "SAME_LANGUAGE" as const : plan.error;
    const partial = !!result?.segments.some(item => item.state === "failed");

    // 대기가 끝나도 전송하지 않는다. 시각이 지나면 사용자 조작만 허용한다.
    useEffect(() => {
        if (!pause) return;
        const timer = setTimeout(() => {
            setPause(null);
            setNotice(null);
        }, Math.max(0, pause.until - Date.now()));
        return () => clearTimeout(timer);
    }, [pause]);

    // 응답이 먼저 도착한 경우도 현재 실행의 참조를 잃으면 반영할 수 없다.
    const discard = useCallback(() => {
        current.current?.controller.abort();
        current.current = null;
        setResult(null);
        setActive(-1);
        setBusy(false);
        setNotice(null);
        setBlocked(false);
    }, []);

    const clear = useCallback(() => {
        discard();
        setDraft(previous => ({ ...previous, text: "" }));
    }, [discard]);

    useEffect(() => {
        window.addEventListener("pagehide", clear);
        window.addEventListener("pageshow", restore);

        // 브라우저가 뒤로 가기 캐시에서 폼 값을 복원해도 이전 본문은 표시하지 않는다.
        function restore(event: PageTransitionEvent) {
            if (event.persisted) clear();
        }
        window.addEventListener(AUTH_SIGN_OUT_STARTED_EVENT, clear);
        window.addEventListener(AUTH_UNAUTHORIZED_EVENT, clear);
        return () => {
            window.removeEventListener("pagehide", clear);
            window.removeEventListener("pageshow", restore);
            window.removeEventListener(AUTH_SIGN_OUT_STARTED_EVENT, clear);
            window.removeEventListener(AUTH_UNAUTHORIZED_EVENT, clear);
            current.current?.controller.abort();
            current.current = null;
        };
    }, [clear]);

    // 원문과 설정을 바꾸면 이전 판의 구간 응답도 폐기한다.
    function edit(patch: Partial<Draft>) {
        discard();
        setDraft(previous => ({ ...previous, ...patch }));
    }

    // 재시도 중의 불명확한 실패는 그 구간만 잠근다.
    function lock(index?: number) {
        if (index === undefined) setBlocked(true);
        else setResult(previous => previous && ({
            ...previous,
            segments: previous.segments.map((item, i) => i === index
                ? { ...item, state: "failed", error: "OUTCOME_UNKNOWN", translation: null } : item),
        }));
    }

    // 브라우저 대기만 취소하며 이미 전송한 실행은 새 키로 다시 시작하지 않는다.
    function cancel() {
        const ticket = current.current;
        if (!ticket) return;
        current.current = null;
        ticket.controller.abort();
        lock(ticket.index);
        setBusy(false);
        setNotice("cancelled");
    }

    const disabled = !!invalid || !plan.spans.length || busy || !!pause || blocked;

    // 단일 구간은 임시 실패가 확인된 원문만 제출한다. 전체 성공 시에만 전체 재번역을 허용한다.
    async function submit(index?: number) {
        if (disabled || current.current) return;
        const segment = index === undefined ? undefined : result?.segments[index];
        if (index === undefined ? partial : segment?.error !== "TEMPORARILY_UNAVAILABLE") return;
        const text = segment ? plan.chars.slice(segment.start, segment.end).join("") : plan.text;
        const input = { ...draft, text };
        const ticket = { controller: new AbortController(), index };
        current.current = ticket;
        setBusy(true);
        setNotice(null);

        try {
            // 키를 만들기 전에 미결 여부를 확인하고 취소 직후에도 중복을 막는다.
            const key = await identity(input);
            if (current.current !== ticket) return;
            if (uncertain.current.has(key)) {
                lock(index);
                setNotice("OUTCOME_UNKNOWN");
                return;
            }
            uncertain.current.add(key);
            const response = await translate(input, owner, ticket.controller.signal);
            if (current.current !== ticket) return;

            // 같은 판의 결과만 병합한다. 잃어버린 응답은 사용자가 수정해도 다시 보내지 않는다.
            if ("result" in response) {
                const updated = index === undefined || !result
                    ? response.result : mergeSegment(result, index, response.result);
                if (!response.result.segments.some(item => item.state === "failed")) {
                    uncertain.current.delete(key);
                }
                setResult(updated);
                setActive(index ?? 0);
            } else {
                if (response.blocked) lock(index);
                else uncertain.current.delete(key);
                if (response.code === "login") clear();
                if (response.seconds) {
                    setPause({ seconds: response.seconds, until: Date.now() + response.seconds * 1000 });
                }
                setNotice(response.code);
            }
        } catch {
            if (current.current === ticket) {
                lock(index);
                setNotice("OUTCOME_UNKNOWN");
            }
        } finally {
            if (current.current === ticket) {
                current.current = null;
                setBusy(false);
            }
        }
    }

    return {
        draft, plan, result, partial, notice, busy, pause, disabled, invalid, active,
        edit, clear, setActive, cancel, submit,
    };
}
