"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale } from "next-intl";
import { useSession } from "next-auth/react";

import { library, save } from "./api";
import { listeningCopy, type Copy } from "./messages";
import { selections, tabs, type Episode, type Mark, type Selection, type Tab } from "./model";
import { Player } from "./Player";
import styles from "./listening.module.css";

/** 세션이 바뀌면 이전 사용자의 목록과 재생기를 함께 폐기한다. */
export function Listening() {
    const t = listeningCopy(useLocale());
    const { data, status } = useSession();
    const id = data?.loginSessionId;
    if (status !== "authenticated" || !id) {
        return <main className={styles.page}>{t(status === "loading" ? "loading" : "login")}</main>;
    }
    return <Studio key={id} session={id} t={t} />;
}

/** 명시적으로 저장한 항목만 동기화하고, 채널 전환 중에도 현재 음원을 유지한다. */
function Studio({ session, t }: { session: string; t: Copy }) {
    const [tab, setTab] = useState<Tab>("home");
    const [episodes, setEpisodes] = useState<Episode[]>([]);
    const [marks, setMarks] = useState<Mark[]>([]);
    const [selection, setSelection] = useState<Selection & { play: boolean; key: number; single: boolean }>();
    const [status, setStatus] = useState<"loading" | "ready" | "failure">("loading");
    const [error, setError] = useState(false);
    const [busy, setBusy] = useState(false);
    const [attempt, setAttempt] = useState(0);
    const writing = useRef<AbortController | null>(null);

    // 요청 실패나 느린 응답이 다른 계정의 상태를 덮어쓰지 않게 한다.
    useEffect(() => {
        const controller = new AbortController();
        const { signal } = controller;
        library(session, signal).then((data) => {
            if (signal.aborted) return;
            setEpisodes(data.episodes);
            setMarks(data.marks);
            if (data.episodes[0]) setSelection({ episode: data.episodes[0], line: 0, play: false, key: 0, single: false });
            setStatus("ready");
        }).catch(() => {
            if (!signal.aborted) setStatus("failure");
        });
        return () => {
            controller.abort();
            writing.current?.abort();
        };
    }, [session, attempt]);

    // 같은 대사의 보관과 복습은 독립적으로 변경한다.
    async function toggle(mark?: Mark) {
        if (writing.current || (!mark && !window.confirm(t("confirm")))) return;
        const remaining = mark ? marks.filter((item) =>
            item.episode !== mark.episode || item.line !== mark.line || item.kind !== mark.kind) : [];
        const enabled = remaining.length === marks.length;
        const controller = new AbortController();
        writing.current = controller;
        setBusy(true);
        setError(false);

        // 저장에 성공한 뒤에만 현재 목록을 갱신한다.
        try {
            await save(session, controller.signal, mark && { ...mark, enabled });
            if (!controller.signal.aborted) setMarks(mark && enabled ? [mark, ...remaining] : remaining);
        } catch {
            if (!controller.signal.aborted) setError(true);
        } finally {
            writing.current = null;
            if (!controller.signal.aborted) setBusy(false);
        }
    }

    const queue = selections(episodes, marks, tab, new Date().getHours());
    const personal = tab === "rewind" || tab === "saved" || tab === "insights";
    const current = queue.findIndex((item) => selection?.episode.id === item.episode.id && item.line === selection.line);

    // 새 선택마다 이전 재생기와 자막 타이머를 해제한다.
    function choose(item: Selection) {
        setSelection((prev) => ({ ...item, single: personal, play: true, key: (prev?.key ?? 0) + 1 }));
    }

    return (
        <main className={styles.page}>
            <p className={styles.kicker}>TranslaCat　/　Listening</p>
            <h1>{t("title")}</h1>
            <nav className={styles.tabs} aria-label={t("list")}>
                {tabs.map((id) => <button key={id} aria-pressed={id === tab} onClick={() => setTab(id)}>{t(id)}</button>)}
            </nav>
            {status !== "ready" && <p role="status">{t(status)}</p>}
            {status === "failure" && <button onClick={() => {
                setStatus("loading");
                setAttempt(attempt + 1);
            }}>{t("retry")}</button>}
            {status === "ready" && <div className={styles.layout}>
                <div>
                    {selection && <Player key={selection.key} episode={selection.episode} line={selection.line}
                        single={selection.single} autoPlay={selection.play}
                        t={t} marks={marks} busy={busy} onMark={toggle}
                        next={current >= 0 && queue[current + 1] ? () => choose(queue[current + 1]) : undefined} />}
                    {error && <p role="alert">{t("saveFailed")}</p>}
                </div>
                <section className={styles.list}>
                    <h2>{t(tab === "home" ? "list" : tab)} · {queue.length}</h2>
                    {tab === "insights" && <>
                        <p>{t("stats")}</p>
                        {(["radio", "shorts", "world", "drama"] as const).map((kind) =>
                            <div key={kind} className={styles.stat}>
                                <span>{t(kind)}</span><b>{queue.filter(({ episode }) => episode.kind === kind).length}</b>
                            </div>)}
                        {marks.length > 0 && <button disabled={busy} onClick={() => toggle()}>{t("clear")}</button>}
                    </>}
                    {!queue.length && <p>{t("empty")}</p>}
                    {queue.map((item, i) => <button key={item.episode.id + ":" + item.line}
                        className={styles.row} aria-current={current === i} onClick={() => choose(item)}>
                        <small>{String(i + 1).padStart(2, "0")}</small>
                        <span>
                            <small>{t(item.episode.kind)} · {item.episode.level}</small>
                            <strong>{personal ? item.episode.lines[item.line].ja : item.episode.title}</strong>
                        </span>
                    </button>)}
                </section>
            </div>}
        </main>
    );
}
