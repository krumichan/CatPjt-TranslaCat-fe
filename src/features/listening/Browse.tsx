import { ArrowRight, CirclePlay, Headphones, Play } from "lucide-react";
import type { Broadcast } from "./broadcast";
import type { Copy } from "./messages";
import { runningTime } from "./radioFormat";
import { byLevel, category, voices, type Entry, type Section } from "./shelf";
import styles from "./listening.module.css";

type Props = {
    catalog: Broadcast[];
    section: Section;
    levels: string[];
    level: string;
    setLevel: (level: string) => void;
    history: Entry[];
    entries: Entry[];
    browse: (key: Section) => void;
    choose: (entry: Entry) => void;
    t: Copy;
};

/** 고정된 로컬 그림만 참조한다. 같은 회차의 두 음성판은 같은 표지를 쓴다. */
function artwork(id: string) {
    const topics: Record<string, string> = {
        "radio-milk": "coffee", "radio-parcel": "bag", "radio-photo": "photo",
        "radio-20261223": "bus", "radio-20261224": "bag", "radio-20261225": "photo",
    };
    const index = Array.from(id).reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
    return topics[id] ?? ["bus", "bag", "photo", "food", "coffee"][index % 5];
}

/** 최근 회차를 먼저 제안하고 실제로 재생할 수 있는 형식만 표시한다. */
export function Browse({ catalog, section, entries, history, choose, browse, t, levels, level, setLevel }: Props) {
    const groups = (["podcast", "listeningShorts", "radio"] as const).filter((kind) =>
        catalog.some((episode) => category(episode) === kind));
    const personal = section === "saved" || section === "rewind" || section === "history";
    const tabs: Section[] = personal ? ["discover", "saved", "rewind", "history"]
        : ["discover", ...groups.filter((key) => groups.length > 1 || key !== "radio"), "saved"];
    const featured = history[0] ?? { episode: catalog[0], line: 0 };
    const { episode, line } = featured;
    const elapsed = line ? episode.lines[line].startMs : 0;
    const shelves = (["listeningShorts", "podcast", "radio"] as const).filter((key) =>
        groups.includes(key) && (section === "discover" || section === key));
    // 보관함에서 첫 문장을 저장해도 같은 회차의 전체 재생 항목과 섞이지 않게 한다.
    const bins = section === "saved" && entries.length ? [
        { key: "savedEpisodes" as const, rows: entries.filter((entry) => entry.whole) },
        { key: "savedLines" as const, rows: entries.filter((entry) => !entry.whole) },
    ].filter((bin) => bin.rows.length) : personal ? [{ key: section, rows: entries }] : shelves.map((key) => ({
        key,
        rows: byLevel(catalog, key, level).map((item) =>
            history.find((row) => row.episode.audio === item.audio) ?? { episode: item, line: 0 }),
    }));

    return (
        <>
            <nav className="tc-tabs" aria-label={t("format")}>
                {tabs.map((key) => <button key={key} aria-current={section === key ? "page" : undefined} onClick={() => browse(key)}>
                    {t(key)}
                </button>)}
            </nav>
            {section === "discover" && <section className={styles.hero}>
                <span><Headphones size={16} />{t(category(episode))} · {episode.level}</span>
                <h2>{episode.title}</h2>
                <p lang="ja">{episode.jaTitle}</p>
                <div className={styles.timeline}>
                    {runningTime(elapsed)}
                    <progress max={episode.durationMs} value={elapsed} aria-label={t("seek")} />
                    {runningTime(episode.durationMs)}
                </div>
                <button onClick={() => choose(featured)}>
                    <Play size={16} fill="currentColor" />{t(elapsed ? "continue" : "start")}
                </button>
            </section>}
            {levels.length > 0 && <div className={styles.levels} role="group" aria-label={t("level")}>
                {["", ...levels].map((id) => <button key={id} aria-pressed={level === id}
                    onClick={() => setLevel(id)}>{id || t("home")}</button>)}
            </div>}
            {bins.map(({ key, rows }) => {
                const tiles = key === "listeningShorts" && section === "discover";
                const limit = section !== "discover" || groups.length === 1 ? rows.length : tiles ? 4 : 3;
                return (
                    <section key={key} className={styles.shelf}>
                        <div className={styles.heading}>
                            <h2>{t(key)} <small>{rows.length}</small></h2>
                            {rows.length > limit && key !== "savedEpisodes" && key !== "savedLines" &&
                                <button onClick={() => browse(key)}>{t("all")}<ArrowRight size={16} /></button>}
                        </div>
                        {!rows.length && <p>{t(key === "history" ? "noHistory" : key === "saved" ? "emptySaved" : "empty")}</p>}
                        <div className={tiles ? styles.tiles : styles.rows}>
                            {rows.slice(0, limit).map((entry) => {
                                const item = entry.episode;
                                const sentence = key === "savedLines" || key === "rewind";
                                const caption = item.lines[entry.line];
                                return (
                                    <button key={item.audio + ":" + entry.line} onClick={() => choose(entry)}>
                                        <span className={styles.art}>
                                            <svg aria-hidden viewBox="0 0 200 120">
                                                <use href={"/images/listening-covers.svg#tc-" + artwork(item.id)} />
                                            </svg>
                                            {tiles && <span>{runningTime(item.durationMs)}</span>}
                                        </span>
                                        <span className={styles.info}>
                                            <strong lang={sentence ? "ja" : "ko"}>{sentence ? caption.ja : item.title}</strong>
                                            {sentence && <span lang="ko">{caption.ko}</span>}
                                            <small>
                                                {item.level} · {t(category(item))}
                                                {personal && " · " + voices(item)}
                                                {!tiles && " · " + (entry.line ? runningTime(caption.startMs) + " / " : "")
                                                    + runningTime(item.durationMs)}
                                            </small>
                                        </span>
                                        {!tiles && <CirclePlay size={25} aria-hidden />}
                                    </button>
                                );
                            })}
                        </div>
                    </section>
                );
            })}
        </>
    );
}
