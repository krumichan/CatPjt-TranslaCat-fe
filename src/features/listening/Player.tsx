import { Choice } from "@/components/common/Choice";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Bookmark, Pause, Play, Repeat1, RotateCcw, SkipBack, SkipForward } from "lucide-react";

import { radioFormat, runningTime } from "./radioFormat";
import { Deck, type Frame } from "./deck";
import type { CaptionPart } from "./furigana";
import { useListeningReadings } from "./useListeningReadings";
import type { Copy } from "./messages";
import type { Caption, Mark, Mode, Selection } from "./model";
import styles from "./listening.module.css";

type Props = Selection & {
    t: Copy;
    readingSession?: string;
    marks: Mark[];
    busy: boolean;
    autoPlay: boolean;
    single: boolean;
    onMark?: (mark: Mark) => void;
    episodeSaved?: boolean;
    onBookmark?: () => void;
    next?: () => void;
    onProgress?: (line: number) => void;
    duration?: number;
    mini?: boolean;
    audio?: HTMLAudioElement;
    open?: () => void;
    footer?: ReactNode;
};

// 바깥 페이지와 키보드 포커스는 유지하고 열린 대본 안에서만 현재 문장을 가운데 맞춘다.
function centerLine(script: HTMLDetailsElement | null) {
    if (!script?.open) return;
    const list = script.querySelector<HTMLElement>("[data-transcript]");
    const row = list?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!list || !row) return;

    const offset = row.getBoundingClientRect().top - list.getBoundingClientRect().top;
    list.scrollTop += offset - (list.clientHeight - row.offsetHeight) / 2;
}

// 원문과 읽기는 HTML로 해석하지 않고 텍스트 노드로 표시한다.
function renderCaption(parts: CaptionPart[]) {
    return parts.map(({ text, kana }, i) => kana ? <ruby key={i}>{text}<rt>{kana}</rt></ruby> : text);
}

/** 단일 회차의 재생과 자막, 최근 대사 비교를 제공한다. */
export function Player({
    episode, line, t, readingSession, autoPlay, single, marks, busy, onMark, next,
    duration, onProgress, mini, open, footer, audio, episodeSaved, onBookmark,
}: Props) {
    const [frame, setFrame] = useState<Frame>({ index: line, step: "original", playing: false, failed: false });
    const [caption, setCaption] = useState<Caption>("dual");
    const [mode, setMode] = useState<Mode>("normal");
    const [loopEpisode, setLoopEpisode] = useState(false);
    const script = useRef<HTMLDetailsElement>(null);
    const [speed, setSpeed] = useState(1);
    const [help, setHelp] = useState<number | null>(null);
    const [revealed, setRevealed] = useState<number | null>(null);
    const [delayed, setDelayed] = useState<number | null>(null);
    const deck = useRef<Deck | null>(null);
    const [anchor, setAnchor] = useState(line);
    const advance = useRef(next);
    const { lines } = episode;

    // 재생 시간이 갱신될 때마다 긴 대본을 다시 분석하지 않고 동일한 자막을 세 화면에 쓴다.
    const parts = useListeningReadings(lines, readingSession);
    const subtitles = useMemo(() => parts.map((item) => renderCaption(item.main)), [parts]);

    // 목록이 바뀌어도 이전 음원을 다시 생성하지 않는다.
    useEffect(() => { advance.current = next; }, [next]);
    useLayoutEffect(() => {
        const player = new Deck(episode, line, setFrame, () => advance.current?.(), audio);
        player.setSingle(single);
        deck.current = player;
        if (autoPlay) player.play(line);
        return () => {
            player.dispose();
            deck.current = null;
        };
    }, [episode, line, autoPlay, single, audio]);
    useLayoutEffect(() => {
        deck.current?.configure(mode, speed, loopEpisode);
    }, [mode, speed, loopEpisode, episode, line, autoPlay, single, audio]);

    const started = frame.elapsedMs !== undefined;

    // 자막이 바뀌거나 실제 재생이 시작된 때만 위치를 저장한다.
    useEffect(() => {
        if (frame.playing && !frame.failed && started) onProgress?.(frame.index);
    }, [frame.index, frame.playing, frame.failed, started, onProgress]);

    // 대사가 바뀌면 이전 지연 타이머에서 다른 자막을 열지 않는다.
    useEffect(() => {
        if (caption !== "delay") return;
        const timer = window.setTimeout(() => setDelayed(frame.index), 1000);
        return () => window.clearTimeout(timer);
    }, [frame.index, caption]);

    const index = help ?? frame.index;
    // 같은 문장 안에서는 재생 시간 갱신이나 사용자의 스크롤에 반응하지 않는다.
    useLayoutEffect(() => {
        if (!mini) centerLine(script.current);
    }, [index, mini]);

    const current = lines[index];
    const show = help !== null || revealed === index || caption === "dual" || caption === "ja"
        || (caption === "delay" && delayed === index);
    const translated = help !== null || revealed === index || caption === "dual" || frame.step === "meaning";
    // 보관함과 다시 듣기 표시를 별도로 확인한다.
    function marked(kind: Mark["kind"]) {
        return marks.some((mark) => mark.kind === kind && mark.line === index && mark.episode === episode.id);
    }

    // 도움 화면에서는 대사를 따로 재생하더라도 다음 대사로 흘러가지 않게 한다.
    function preview(slow: boolean) {
        deck.current?.preview(index, slow);
    }

    // 최근 대사 목록을 열거나 선택한 대사에서 일반 재생으로 복귀한다.
    function assist() {
        if (help === null) {
            deck.current?.pause();
            setAnchor(frame.index);
            setHelp(frame.index);
        } else {
            setHelp(null);
            deck.current?.play(index);
        }
    }

    const format = radioFormat(episode.id);
    const elapsed = frame.elapsedMs ?? lines[frame.index].startMs;
    if (mini) return (
        <aside className={styles.mini}>
            <button onClick={open}>{episode.title} · {runningTime(elapsed)}</button>
            <button aria-label={t(frame.playing ? "pause" : "listen")} onClick={() => {
                setHelp(null);
                deck.current?.toggle();
            }}>{frame.playing ? <Pause /> : <Play />}</button>
        </aside>
    );

    return (
        <div className={styles.playerGrid}>
        <section className={styles.panel} aria-label={episode.title}>
            <div className={styles.cover}>
                <small>{t(format === "home" ? episode.kind : format)} · {episode.level}</small>
                <h2>{episode.title}</h2>
                {!episode.audio && <small>{t("device")}</small>}
                {onBookmark && <button type="button" className={styles.bookmark} disabled={busy}
                    aria-label={t("saveEpisode")} aria-pressed={episodeSaved} onClick={onBookmark}
                    title={t(episodeSaved ? "removeEpisode" : "saveEpisode")}>
                    <Bookmark size={21} aria-hidden fill={episodeSaved ? "currentColor" : "none"} />
                </button>}
            </div>
            <div className={styles.body}>
                <div className={styles.subtitle}>
                    <small>{current.speaker}　·　{index + 1} / {lines.length}</small>
                    {show && <p lang="ja">{subtitles[index]}</p>}
                    {translated && <p lang="ko">{current.ko}</p>}
                    {(caption === "tap" || caption === "off" || caption === "delay") && help === null &&
                        <button onClick={() => setRevealed(revealed === index ? null : index)}>
                            {t(revealed === index ? "hide" : "reveal")}
                        </button>}
                    {frame.reply && help === null && show && current.response && <div className={styles.reply}>
                        <span lang="ja">{current.response.speaker}　{renderCaption(parts[index].reply ?? [{ text: current.response.ja }])}</span>
                        {translated && <span>　{current.response.ko}</span>}
                    </div>}
                    {current.term && translated && <aside><b>{current.term}</b>　{current.note}</aside>}
                </div>
                {duration ? <div className={styles.scrub}>
                    {runningTime(elapsed)}
                    <input aria-label={t("seek")} type="range" min={0} max={duration} step={100}
                        value={Math.round(elapsed / 100) * 100} aria-valuetext={runningTime(elapsed)}
                        disabled={help !== null || single}
                        onChange={(event) => deck.current?.seek(event.currentTarget.valueAsNumber)} />
                    {runningTime(duration)}
                </div> : <progress max={lines.length} value={index + 1} aria-label={t("list")} />}
                {help === null && <div className={styles.transport}>
                    <button disabled={!index} aria-label={t("previous")} onClick={() => deck.current?.play(index - 1)}>
                        <SkipBack size={19} />
                    </button>
                    <button aria-label={t("replayLine")} title={t("replayLine")}
                        onClick={() => deck.current?.play(index)}><RotateCcw size={20} /></button>
                    <button className={styles.play} aria-label={t(frame.playing ? "pause" : "listen")}
                        onClick={() => deck.current?.toggle()}>{frame.playing ? <Pause /> : <Play />}</button>
                    <button disabled={index === lines.length - 1 && !next} aria-label={t("next")}
                        onClick={() => index < lines.length - 1 ? deck.current?.play(index + 1) : next?.()}>
                        <SkipForward size={19} />
                    </button>
                    {onMark && <button disabled={busy} aria-label={t("saveLine")} title={t("saveLine")} aria-pressed={marked("saved")}
                        onClick={() => onMark({ episode: episode.id, line: index, kind: "saved" })}><Bookmark size={19} /></button>}
                </div>}
                {frame.failed && <p role="alert">{t("unavailable")}</p>}
                {help !== null && <section className={styles.help}>
                    <h3>{t("recent")}</h3>
                    {lines.map((item, i) => i <= anchor && i > anchor - 5 &&
                        <button key={i} lang="ja" aria-pressed={help === i} onClick={() => {
                            deck.current?.pause();
                            setHelp(i);
                        }}>{subtitles[i]}</button>)}
                    <div className={styles.actions}>
                        <button onClick={() => preview(false)}>{t("replay")}</button>
                        <button onClick={() => preview(true)}>{t("slower")}</button>
                    </div>
                </section>}
                <div className={styles.actions}>
                    <button className={styles.assist} onClick={assist}>{t(help === null ? "help" : "continue")}</button>
                    {!single && duration && help === null && (
                        <button className={styles.loop} aria-pressed={loopEpisode} onClick={() => {
                            if (mode === "repeat") setMode("normal");
                            setLoopEpisode(!loopEpisode);
                        }}>
                            <Repeat1 size={16} aria-hidden />{t("loopEpisode")}
                        </button>
                    )}
                    {onMark && <button aria-pressed={marked("rewind")} disabled={busy}
                        onClick={() => onMark({ episode: episode.id, line: index, kind: "rewind" })}>
                        {marked("rewind") ? "✓ " : "+ "}{t("rewind")}
                    </button>}
                    {next && <button onClick={next}>{t("nextStory")}</button>}
                </div>
                <div className={styles.settings}>
                    <label>{t("captions")}
                        <Choice value={caption} onChange={(e) => {
                            setRevealed(null);
                            setDelayed(null);
                            setCaption(e.target.value as Caption);
                        }}>
                            {(["ja", "dual", "delay", "tap", "off"] as const).map((k) =>
                                <option value={k} key={k}>{t(k)}</option>)}
                        </Choice>
                    </label>
                    <label>{t("speed")}
                        <Choice value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
                            {[0.65, 0.8, 1, 1.15, 1.3].map((rate) => <option key={rate} value={rate}>{rate}×</option>)}
                        </Choice>
                    </label>
                    <label>{t("mode")}
                        <Choice value={mode} onChange={(e) => {
                            const value = e.target.value as Mode;
                            if (value === "repeat") setLoopEpisode(false);
                            setMode(value);
                        }}>
                            {(["normal", "repeat", "sandwich", "slow"] as const).map((k) =>
                                <option key={k} value={k}>{t(k)}</option>)}
                        </Choice>
                    </label>
                </div>
                {footer}
            </div>
        </section>
        <details ref={script} className={styles.script} open={caption === "dual" || caption === "ja"}
            onToggle={(event) => centerLine(event.currentTarget)}>
            <summary>{t("transcript")} · {lines.length}</summary>
            <div className={styles.dialogue} data-transcript="">
                {lines.map((item, i) => <button key={i} aria-current={index === i} onClick={() => {
                    setHelp(null);
                    deck.current?.play(i);
                }}>
                    <small>{item.speaker} · {runningTime(item.startMs)}</small>
                    <span lang="ja">{subtitles[i]}</span>
                    {caption === "dual" && <span lang="ko">{item.ko}</span>}
                </button>)}
            </div>
        </details>
        </div>
    );
}
