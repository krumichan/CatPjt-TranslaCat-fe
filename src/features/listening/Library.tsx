"use client";

import { Choice } from "@/components/common/Choice";
import { ask } from "@/components/common/PromptHost";
import { useCallback, useState } from "react";
import { ArrowLeft, Bookmark, History } from "lucide-react";
import { Mascot } from "@/components/service-select/Mascot";

import type { Broadcast } from "./broadcast";
import type { Copy } from "./messages";
import { availableLevels, byLevel, category, collection, isPrivate, voices, type Entry, type Section } from "./shelf";
import { useCatalog } from "./useCatalog";
import { useListeningRecords } from "./useListeningRecords";
import { Browse } from "./Browse";
import { Player } from "./Player";
import styles from "./listening.module.css";

type Playing = Entry & { audio: HTMLAudioElement; queue: Entry[]; key: number; single: boolean };
type Props = { admin: boolean; scope: string; session?: string; readingSession?: string; t: Copy };

/** 권한별 회차를 합쳐 보여 주고 목록으로 돌아가도 한 플레이어를 유지한다. */
export function Library({ admin, scope, session, readingSession, t }: Props) {
    const standard = useCatalog("standard", true);
    const fish = useCatalog("fish", admin);
    const records = useListeningRecords(scope, session, standard.episodes, fish.episodes);
    const [section, setSection] = useState<Section>("discover");
    const [filters, setFilters] = useState<Partial<Record<Section, string>>>({});
    const [playing, setPlaying] = useState<Playing>();
    const [full, setFull] = useState(false);

    // 관리자 판이 늦게 도착해도 현재 재생 중인 음원을 강제로 바꾸지 않는다.
    const catalog = collection(standard.episodes, fish.episodes, admin);
    // 전체 플레이어가 목록을 대체해도 형식별 선택을 유지한다.
    const levels = availableLevels(catalog, section);
    const selected = filters[section] ?? "";
    const level = levels.includes(selected) ? selected : "";
    const saved = records.saved("saved");
    const rewind = records.saved("rewind");
    const personal = section === "saved" || section === "rewind";
    const entries: Entry[] = section === "history" ? records.history
        : section === "saved" ? [...records.bookmarks, ...saved] : rewind;
    const episode = playing?.episode;
    const track = records.track;
    const progress = useCallback((line: number) => {
        if (episode) track(episode, line);
    }, [episode, track]);
    const alternate = admin && episode
        ? (isPrivate(episode) ? standard : fish).episodes.find((item) => item.id === episode.id)
        : undefined;
    const local = !session || (episode && isPrivate(episode));
    const marks = (["saved", "rewind"] as const).flatMap((kind) =>
        (kind === "saved" ? saved : rewind).filter((entry) => entry.episode.audio === episode?.audio)
            .map((entry) => ({ episode: entry.episode.id, kind, line: entry.line })));

    // 목록과 플레이어 사이를 이동할 때 휴대폰의 이전 스크롤 위치에 갇히지 않게 한다.
    function browse(key: Section) {
        setSection(key);
        setFull(false);
        window.scrollTo(0, 0);
    }

    // 탐색 중 다른 탭을 열어도 연속 재생 순서는 처음 선택한 목록을 따른다.
    function choose(entry: Entry) {
        const group = (isPrivate(entry.episode) ? fish : standard).episodes;
        // 보관한 회차는 끝까지 재생하고 저장한 문장은 같은 종류의 문장끼리만 복습한다.
        const single = personal && !entry.whole;
        const list = personal
            ? entries.filter((row) => row.whole === entry.whole)
            : byLevel(group, category(entry.episode), level).map((item) => ({ episode: item, line: 0 }));
        const index = list.findIndex((item) => item.episode.audio === entry.episode.audio
            && (!personal || item.line === entry.line));
        const queue = index < 0 ? [] : list.slice(index + 1);
        const audio = playing?.audio ?? new Audio();
        setPlaying((prev) => ({ ...entry, audio, key: (prev?.key ?? 0) + 1, single, queue }));
        setFull(true);
        window.scrollTo(0, 0);
    }

    // 회차와 음성이 같은 재생기를 재사용해 목록 복귀 시 재생 위치를 지킨다.
    function advance() {
        setPlaying((prev) => {
            if (!prev?.queue.length) return prev;
            const [entry, ...queue] = prev.queue;
            return { ...entry, audio: prev.audio, key: prev.key + 1, single: prev.single, queue };
        });
    }

    return (
        <main className={styles.page}>
            <header className={styles.heading}>
                {full ? <button onClick={() => browse(section)}><ArrowLeft size={18} />{t("back")}</button>
                    : <div className={styles.libraryTitle}>
                        <Mascot scene="listening" interactive className={styles.headphones} />
                        <h1>{t("title")}</h1>
                    </div>}
                <button onClick={() => browse(full ? "saved" : "history")}>
                    {full ? <Bookmark size={17} /> : <History size={17} />}
                    {t(full ? "saved" : "history")}
                </button>
            </header>
            {[standard, fish].map((source, i) => source.failed && (
                <div role="alert" key={i}>
                    {t(catalog.length ? "editionError" : "failure")}
                    <button onClick={source.retry}>{t("retry")}</button>
                </div>
            ))}
            {records.unavailable && <div role="alert">
                {t("syncError")}<button onClick={records.retry}>{t("retry")}</button>
            </div>}
            {records.error && <p role="alert">{t("saveFailed")}</p>}
            {!catalog.length && (standard.pending || fish.pending) && <p role="status">{t("loading")}</p>}
            {!full && catalog.length > 0 && <>
                <Browse catalog={catalog} t={t} section={section} browse={browse}
                    level={level} levels={levels}
                    setLevel={(value) => setFilters((prev) => ({ ...prev, [section]: value }))}
                    entries={entries} history={records.history} choose={choose} />
                {personal && (records.bookmarks.length > 0 || saved.length > 0 || rewind.length > 0) &&
                    <button disabled={records.busy} onClick={async () => {
                        if (await ask(t("confirm"))) void records.clear();
                    }}>{t("clear")}</button>}
                {section === "history" && records.history.length > 0 &&
                    <button onClick={records.clearHistory}>{t("clearHistory")}</button>}
            </>}
            {playing && episode && <Player key={playing.key} episode={episode} line={playing.line}
                readingSession={readingSession} autoPlay audio={playing.audio} single={playing.single} t={t} marks={marks} busy={records.busy}
                episodeSaved={records.bookmarks.some((entry) => entry.episode.audio === episode.audio)}
                onBookmark={() => records.bookmark(episode)}
                onMark={records.canMark(episode) ? (mark) => void records.toggle(episode, mark) : undefined}
                next={playing.queue.length ? advance : undefined}
                duration={episode.durationMs} onProgress={progress}
                mini={!full} open={() => { setFull(true); window.scrollTo(0, 0); }}
                footer={<div className={styles.voice}>
                    <span>{t("synthetic")} ·</span>
                    {alternate && !playing.single
                        ? <Choice aria-label={t("voices")} value={voices(episode)}
                            onChange={() => choose({ episode: alternate, line: 0 })}>
                            {[episode, alternate].map((version: Broadcast) =>
                                <option key={version.audio}>{voices(version)}</option>)}
                        </Choice>
                        : <span>{voices(episode)}</span>}
                    <small>{t(local ? "deviceOnly" : records.canMark(episode) ? "account" : "episodeOnly")}</small>
                </div>} />}
        </main>
    );
}
