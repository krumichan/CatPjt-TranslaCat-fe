"use client";

import { useEffect, useState } from "react";
import { useLocale } from "next-intl";
import { useSession } from "next-auth/react";
import { Headphones, Radio } from "lucide-react";

import { loadBroadcasts, type Broadcast, type Edition } from "./broadcast";
import { radioFormat, runningTime, type RadioFormat } from "./radioFormat";
import { listeningCopy, type Copy } from "./messages";
import { Studio } from "./Listening";
import { Player } from "./Player";
import styles from "./listening.module.css";

/** 기본판은 방문자에게도 열고, 관리자 세션이 바뀌면 전용 플레이어와 자막을 함께 폐기한다. */
export function RadioLibrary() {
    const { data, status } = useSession();
    const t = listeningCopy(useLocale());
    const id = status === "authenticated" && data?.accessToken && data.user.publicId && !data.error
        ? data.loginSessionId : undefined;
    const admin = !!id && data?.user.role === "ADMIN";
    const reviewId = process.env.NEXT_PUBLIC_LISTENING_REVIEW_ENABLED === "true" ? id : undefined;

    // 로그아웃이나 역할 변경 시 기존 복습 목록과 전용 음원을 폐기한다.
    return <Library key={JSON.stringify([id, admin])} admin={admin} session={reviewId} t={t} />;
}

/** 두 음성판 간에는 회차만 이어가고, 재생 위치는 선택한 판의 처음으로 돌린다. */
function Library({ admin, session, t }: { admin: boolean; session?: string; t: Copy }) {
    const [review, setReview] = useState(false);
    const [edition, setEdition] = useState<Edition>("standard");
    const [requested, setRequested] = useState("");
    const [attempt, setAttempt] = useState(0);
    const [result, setResult] = useState<{ episodes?: Broadcast[]; failed?: boolean }>({});
    const [play, setPlay] = useState(false);
    const [format, setFormat] = useState<RadioFormat>("home");

    // 현재 음성판에 실제로 있는 형식만 표시하고 연속 재생도 선택한 목록 안에서 유지한다.
    const all = result.episodes ?? [];
    const formats = (["home", "podcast", "listeningShorts"] as const).filter((key) =>
        key === "home" || all.some((episode) => radioFormat(episode.id) === key));
    const episodes = format === "home" ? all : all.filter((item) => radioFormat(item.id) === format);
    const index = Math.max(0, episodes.findIndex((item) => item.id === requested));
    const current = episodes[index];

    // 이전 판의 느린 응답이 새 선택을 덮어쓰지 않도록 한다.
    useEffect(() => {
        const controller = new AbortController();
        loadBroadcasts(edition, controller.signal).then((episodes) => {
            if (!controller.signal.aborted) setResult({ episodes });
        }).catch(() => {
            if (!controller.signal.aborted) setResult({ failed: true });
        });
        return () => controller.abort();
    }, [edition, attempt]);

    // 음성 변경과 재시도 모두 기존 음원을 먼저 해제한다.
    function reload(next: Edition) {
        if (next === "fish" && !admin) return;
        setResult({});
        setPlay(false);
        setFormat("home");
        setEdition(next);
        setAttempt((n) => n + 1);
    }

    // 형식 전환으로 새 회차를 선택할 때는 사용자가 누르기 전까지 재생하지 않는다.
    function changeFormat(next: RadioFormat) {
        setPlay(false);
        setRequested("");
        setFormat(next);
    }

    // 직접 고르거나 연속 재생으로 넘어간 회차를 처음부터 재생한다.
    function choose(episode: Broadcast) {
        setRequested(episode.id);
        setPlay(true);
    }

    // 두 음성판은 대사 순서가 다를 수 있어 공개판만 복습 목록에 연결한다.
    if (review && session && edition === "standard") {
        return <Studio session={session} t={t} broadcasts={all} close={() => {
            setPlay(false);
            setReview(false);
        }} />;
    }

    return (
        <main className={styles.page}>
            <p className={styles.kicker}>TranslaCat　/　Listening</p>
            <h1>{t("title")}</h1>
            <div className={styles.byline}>
                <Radio size={17} aria-hidden />
                {t("synthetic")} · {edition === "fish" ? "Fish 1 & 2 · Qwen" : current && radioFormat(current.id) === "listeningShorts" ? "Kokoro · jf_alpha & jm_kumo" : "Marin & Cedar"}
            </div>
            {admin && <div className={styles.tabs} role="group" aria-label={t("voices")}>
                <button aria-pressed={edition === "standard"} disabled={edition === "standard"}
                    onClick={() => reload("standard")}>{t("standardEdition")}</button>
                <button aria-pressed={edition === "fish"} disabled={edition === "fish"}
                    onClick={() => reload("fish")}>Fish 1 · Fish 2</button>
            </div>}
            {session && edition === "standard" && current && <div className={styles.tabs}>
                <button onClick={() => setReview(true)}>{t("study")}</button>
            </div>}
            {result.failed && <div role="alert">
                <p>{t("failure")}</p>
                <button onClick={() => reload(edition)}>{t("retry")}</button>
            </div>}
            {!current && !result.failed && <p role="status">{t("loading")}</p>}
            {current && <div className={styles.layout}>
                <Player key={format + current.id} episode={current} line={0} autoPlay={play} single={false}
                    marks={[]} busy={false} t={t}
                    next={episodes[index + 1] ? () => choose(episodes[index + 1]) : undefined} />
                <section className={styles.list}>
                    <h2>{t("list")} · {episodes.length}</h2>
                    {formats.length > 1 && <div className={styles.tabs} role="group" aria-label={t("format")}>
                        {formats.map((key) => (
                            <button key={key} aria-pressed={key === format} disabled={key === format}
                                onClick={() => changeFormat(key)}>{t(key)}</button>
                        ))}
                    </div>}
                    {episodes.map((item, i) => (
                        <button key={item.id} className={styles.row} aria-current={index === i}
                            onClick={() => choose(item)}>
                            <small>{index === i ? <Headphones size={18} aria-hidden />
                                : String(i + 1).padStart(2, "0")}</small>
                            <span>
                                <small>{item.level}　·　{runningTime(item.durationMs)}</small>
                                <strong>{item.title}</strong>
                                <span className={styles.japanese} lang="ja">{item.jaTitle}</span>
                            </span>
                        </button>
                    ))}
                </section>
            </div>}
        </main>
    );
}
