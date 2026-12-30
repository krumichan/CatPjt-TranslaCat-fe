import { useCallback, useEffect, useRef, useState } from "react";
import { library, save } from "./api";
import type { Broadcast } from "./broadcast";
import { reviewable, type Mark } from "./model";
import { isPrivate, position, remember, restore, type Position } from "./shelf";

/** 비공개 창이나 잘못된 이전 데이터가 있어도 재생은 허용한다. */
function read(key: string): Position[] {
    try {
        const data = JSON.parse(localStorage.getItem(key) ?? "[]");
        return Array.isArray(data) ? data.filter((item) => item && typeof item.id === "string").slice(0, 500) : [];
    } catch {
        return [];
    }
}

/** 공개판의 계정 표시와 기기에서만 사용하는 음원별 기록을 분리한다. */
export function useListeningRecords(scope: string, session: string | undefined, standard: Broadcast[], fish: Broadcast[]) {
    const [history, setHistory] = useState(() => read(scope + ":recent"));
    const [local, setLocal] = useState(() => read(scope + ":marks"));
    const [marks, setMarks] = useState<Mark[]>([]);
    const [allowed, setAllowed] = useState<string[]>([]);
    const [error, setError] = useState(false);
    const [unavailable, setUnavailable] = useState(false);
    const [busy, setBusy] = useState(false);
    const [attempt, setAttempt] = useState(0);
    const writing = useRef<AbortController | null>(null);
    const latest = useRef(history);

    // 세션 변경 시 복습 조회와 사용자 요청을 취소한다.
    useEffect(() => {
        if (!session || !standard.length) return;
        const controller = new AbortController();
        library(session, controller.signal).then((data) => {
            if (controller.signal.aborted) return;
            const matched = reviewable(standard, data.episodes);
            setAllowed(matched.map((item) => item.id));
            setMarks(data.marks);
            setUnavailable(matched.length !== standard.length);
        }).catch(() => {
            if (!controller.signal.aborted) setUnavailable(true);
        });
        return () => controller.abort();
    }, [session, standard, attempt]);

    useEffect(() => () => writing.current?.abort(), []);

    // 진도는 대사가 실제로 재생된 뒤에만 변경한다.
    const track = useCallback((item: Broadcast, line: number) => {
        const updated = remember(latest.current, position(item, line));
        latest.current = updated;
        setHistory(updated);
        try {
            localStorage.setItem(scope + ":recent", JSON.stringify(updated));
        } catch {
            // 브라우저 저장소가 막혀 있으면 현재 화면에서만 이어 듣는다.
        }
    }, [scope]);

    // 회차와 문장은 종류를 분리하고 브라우저 쓰기가 성공한 경우에만 표시를 바꾼다.
    function toggleLocal(value: Position) {
        const updated = remember(local, value);
        try {
            localStorage.setItem(scope + ":marks", JSON.stringify(updated));
            setLocal(updated);
            setError(false);
        } catch {
            setError(true);
        }
    }

    // 회차는 로그인 여부와 관계없이 음원 판별 정보만 기기에 남긴다.
    function bookmark(item: Broadcast) {
        if (!writing.current) toggleLocal(position(item, 0, "episode"));
    }

    // 저장 성공 전에 UI에서 항목을 추가하거나 삭제하지 않는다.
    async function toggle(item: Broadcast, mark: Mark) {
        if (writing.current) return;
        setError(false);
        if (isPrivate(item) || !session) {
            toggleLocal(position(item, mark.line, mark.kind));
            return;
        }
        if (!allowed.includes(item.id)) return;

        const remaining = marks.filter((row) =>
            row.kind !== mark.kind || row.episode !== mark.episode || row.line !== mark.line);
        const enabled = remaining.length === marks.length;
        const controller = new AbortController();
        writing.current = controller;
        setBusy(true);
        try {
            await save(session, controller.signal, { ...mark, enabled });
            if (!controller.signal.aborted) setMarks(enabled ? [mark, ...remaining] : remaining);
        } catch {
            if (!controller.signal.aborted) setError(true);
        } finally {
            writing.current = null;
            if (!controller.signal.aborted) setBusy(false);
        }
    }

    // 같은 회차의 서버 표시와 기기 표시를 서로 다른 판에 매핑한다.
    function saved(kind: Mark["kind"]) {
        const device = restore(local, session ? fish : [...fish, ...standard], kind);
        const remote = marks.flatMap((mark) => {
            if (kind !== mark.kind || !allowed.includes(mark.episode)) return [];
            const episode = standard.find((item) => item.id === mark.episode);
            return episode?.lines[mark.line] ? [{ episode, line: mark.line }] : [];
        });
        return [...device, ...remote];
    }

    // 서버 전체 삭제는 기존 Studio와 동일하게 별도 확인 후 요청한다.
    async function clear() {
        if (writing.current) return;
        const controller = new AbortController();
        writing.current = controller;
        setBusy(true);
        setError(false);
        try {
            if (session && marks.length) await save(session, controller.signal);
            if (controller.signal.aborted) return;
            setMarks([]);
            localStorage.removeItem(scope + ":marks");
            setLocal([]);
        } catch {
            if (!controller.signal.aborted) setError(true);
        } finally {
            writing.current = null;
            if (!controller.signal.aborted) setBusy(false);
        }
    }

    // 직접 저장한 대사는 보존하면서 현재 기기의 재생 위치만 지운다.
    function clearHistory() {
        try {
            localStorage.removeItem(scope + ":recent");
            latest.current = [];
            setHistory([]);
        } catch {
            setError(true);
        }
    }

    return {
        bookmarks: restore(local, [...fish, ...standard], "episode"), bookmark,
        clearHistory, history: restore(history, [...fish, ...standard]), track, saved, busy, error, unavailable, clear, toggle,
        canMark: (item: Broadcast) => !session || isPrivate(item) || allowed.includes(item.id),
        retry: () => setAttempt((n) => n + 1),
    };
}
