"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { NovelPlayback, initialPlayback } from "@/features/novel/playback";
import { continuousReadingPlan } from "@/features/novel/recovery";
import { novelReaderService } from "@/services/novel/novelReaderService";
import { AUTH_SIGN_OUT_STARTED_EVENT } from "@/lib/authEvents";
import { NAVIGATION_STARTED_EVENT } from "@/lib/navigationEvents";
import { leavesReaderInCurrentTab } from "@/features/novel/navigationIntent";
import type { NovelLanguage, NovelSegment, ReaderSnapshot, ReadingMode } from "@/types/novel/reader";
import { narrationVoice, type NovelTargetLanguage, type NovelVoice } from "@/features/novel/translationLanguage";

/** 낭독 범위와 사용자 의사를 유지하고 선택한 음성의 재생 준비를 관리한다. */
export function useNovelReadAloud(base: string, snapshot: ReaderSnapshot | null, locale: string, authenticated: boolean, traceId?: string, ownerScope?: string, targetLanguage: NovelTargetLanguage = "ko", voice: NovelVoice = "marin") {
    const [state, setState] = useState(initialPlayback);
    const languageScope = `${locale}:${targetLanguage}`;
    const [languageChoice, setLanguageChoice] = useState<{ locale: string; value: NovelLanguage } | null>(null);
    const originalVoice = voice.startsWith("qwen-prepared-");
    const defaultLanguage = originalVoice || (locale === "ja" && targetLanguage === "ko") ? "ja" : targetLanguage;
    const language: NovelLanguage = languageChoice?.locale === languageScope ? languageChoice.value : defaultLanguage;
    const [rate, setRateState] = useState(1);
    const [follow, setFollow] = useState(false);
    const [repeat, setRepeat] = useState(false);
    const [selectedStart, setSelectedStart] = useState<string>();
    const holdScroll = useRef(false);
    const player = useRef<NovelPlayback | null>(null);
    const sessionEnding = useRef(false);
    const opening = useRef<{ scope: string; segment: NovelSegment; language: NovelLanguage } | null>(null);
    const readingIntent = useRef<{ mode: ReadingMode; selectedId?: string; language: NovelLanguage; revision: string } | null>(null);
    const revision = snapshot?.revision;
    const openingScope = JSON.stringify([ownerScope, base, revision]);
    const policyVersion = snapshot?.audioPolicyVersion;
    const translationPolicy = `${snapshot?.policyVersion ?? ""}:${snapshot?.glossaryVersion ?? ""}`;

    useEffect(() => { sessionEnding.current = false; }, [authenticated, ownerScope]);

    useEffect(() => {
        // signOut의 CSRF/서버 왕복보다 먼저 중단하고 같은 세션의 늦은 클릭도 막는다.
        const stopForSignOut = () => {
            readingIntent.current = null;
            opening.current = null;
            sessionEnding.current = true;
            player.current?.stop();
        };
        window.addEventListener(AUTH_SIGN_OUT_STARTED_EVENT, stopForSignOut);
        return () => window.removeEventListener(AUTH_SIGN_OUT_STARTED_EVENT, stopForSignOut);
    }, []);

    useEffect(() => {
        const stopForNavigation = () => { readingIntent.current = null; opening.current = null; player.current?.stop(); };
        const onAnchor = (event: MouseEvent) => {
            const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
            if (!(anchor instanceof HTMLAnchorElement)) return;
            if (leavesReaderInCurrentTab({
                button: event.button, altKey: event.altKey, ctrlKey: event.ctrlKey,
                metaKey: event.metaKey, shiftKey: event.shiftKey, defaultPrevented: event.defaultPrevented,
                download: anchor.hasAttribute("download"), target: anchor.target, href: anchor.href, currentHref: window.location.href
            })) {
                stopForNavigation();
            }
        };

        // 이동·언어 전환의 사용자 의사를 먼저 받아, 늦은 라우터 응답 사이의 lookahead를 막는다.
        document.addEventListener("click", onAnchor, true);
        window.addEventListener(NAVIGATION_STARTED_EVENT, stopForNavigation);
        window.addEventListener("pagehide", stopForNavigation);
        window.addEventListener("popstate", stopForNavigation);
        return () => {
            document.removeEventListener("click", onAnchor, true);
            window.removeEventListener(NAVIGATION_STARTED_EVENT, stopForNavigation);
            window.removeEventListener("pagehide", stopForNavigation);
            window.removeEventListener("popstate", stopForNavigation);
        };
    }, []);

    useEffect(() => {
        if (!revision || !authenticated) return;

        const instance = new NovelPlayback({
            // Core와 Go 양쪽의 순서 검증 계약이 준비된 환경에서만 두 번째 요청을 앞당긴다.
            allowOpeningLookahead: originalVoice && process.env.NEXT_PUBLIC_NOVEL_OPENING_READ_AHEAD === "1",
            fetchAudio: (id, lang, part, signal, bufferMs, afterSegmentId) => novelReaderService.audio(
                base, revision, id, lang, part, signal, traceId, targetLanguage, narrationVoice(voice, lang),
                bufferMs, afterSegmentId,
            ),
            createAudio: url => new Audio(url),
            createUrl: blob => URL.createObjectURL(blob),
            revokeUrl: url => URL.revokeObjectURL(url),
            now: () => performance.now(),
            onChange: setState,
        });
        player.current = instance;

        // 음색을 교체한 경우 아직 열린 같은 계정·회차의 위치만 새 실행기에 넘긴다.
        const selected = opening.current;
        if (selected?.scope === openingScope && selected.language === "ja" && originalVoice && !sessionEnding.current) {
            instance.prepareFirst(selected.segment, selected.language);
        }
        return () => {
            instance.dispose();
            if (player.current === instance) {
                player.current = null;
                readingIntent.current = null;
            }
        };
    }, [authenticated, openingScope, base, revision, locale, policyVersion, translationPolicy, traceId, targetLanguage, voice, originalVoice]);

    useEffect(() => { player.current?.setRate(rate); }, [rate, ownerScope, base, revision, locale, policyVersion, translationPolicy, traceId, targetLanguage, voice]);

    useEffect(() => {
        const intent = readingIntent.current;
        if (!snapshot
            || !intent
            || intent.revision !== snapshot.revision
            || !authenticated
            || sessionEnding.current) return;

        try {
            const plan = continuousReadingPlan(snapshot, intent.mode, intent.language, intent.selectedId);
            player.current?.appendReady(plan.queue, intent.language, plan.awaitingMore);
        } catch { /* A pending location has no audio yet; no implicit synthesis. */ }
    }, [snapshot, authenticated]);

    // 수동 스크롤 중에는 자동 이동만 보류한다. 같은 모드에서 다른 문장을 계속 선택할 수 있다.
    useEffect(() => {
        if (!follow) return;

        holdScroll.current = false;
        const cancelFollow = () => { holdScroll.current = true; };
        window.addEventListener("wheel", cancelFollow, { passive: true });
        window.addEventListener("touchmove", cancelFollow, { passive: true });
        return () => {
            window.removeEventListener("wheel", cancelFollow);
            window.removeEventListener("touchmove", cancelFollow);
        };
    }, [follow]);

    useEffect(() => {
        if (follow && !holdScroll.current && state.status === "playing" && state.segmentId) {
            document.getElementById(`novel-segment-${state.segmentId}`)?.scrollIntoView({ block: "center", behavior: "instant" });
        }
    }, [follow, state.segmentId, state.status]);

    /** 현재 선택한 위치의 Qwen 원문 첫 조각을 요청한다. 실제 재생과 후속 합성은 별도 명령을 기다린다. */
    const prepareOpeningAudio = (segmentId: string) => {
        if (!snapshot || !authenticated || sessionEnding.current) return;

        const segment = snapshot.segments.find(item => item.id === segmentId && item.plainJa.trim());
        if (!segment) return;

        opening.current = { scope: openingScope, segment, language };
        if (language === "ja" && originalVoice) player.current?.prepareFirst(segment, language);
    };

    /** 다른 언어의 요청을 먼저 중단하고 원문을 선택한 경우 현재 위치에서 다시 준비한다. */
    const setLanguage = (value: NovelLanguage) => {
        if (value === language) return;

        readingIntent.current = null;
        player.current?.stop();
        setLanguageChoice({ locale: languageScope, value });

        const selected = opening.current;
        if (!selected || selected.scope !== openingScope) return;

        selected.language = value;
        if (value === "ja" && originalVoice && authenticated && !sessionEnding.current) {
            player.current?.prepareFirst(selected.segment, value);
        }
    };

    /** 대기 중인 원문 한 조각을 재사용할 수 있게 남기고, 창이 닫힌 동안 재생이나 추가 합성을 막는다. */
    const closeReader = () => {
        readingIntent.current = null;
        opening.current = null;
        player.current?.closeReader();
    };

    const read = useCallback((mode: ReadingMode, selectedId?: string, requestedLanguage = language) => {
        if (!snapshot || !authenticated || sessionEnding.current) return;

        try {
            const plan = continuousReadingPlan(snapshot, mode, requestedLanguage, selectedId);
            readingIntent.current = { mode, selectedId, language: requestedLanguage, revision: snapshot.revision };

            // 탐색 후 음색이나 언어를 바꿔도 이전 위치에서 선합성을 다시 시작하지 않는다.
            const first = plan.queue[0];
            if (mode === "from" && first && opening.current?.scope === openingScope) {
                opening.current = { scope: openingScope, segment: first, language: requestedLanguage };
            }

            setSelectedStart(mode === "from" ? selectedId : undefined);
            holdScroll.current = false;
            setLanguageChoice({ locale: languageScope, value: requestedLanguage });
            player.current?.start(plan.queue, requestedLanguage, plan.awaitingMore);
        } catch {
            player.current?.stop();
            setState({ ...initialPlayback, status: "error", error: "TRANSLATION_NOT_READY" });
        }
    }, [snapshot, authenticated, language, languageScope, openingScope]);

    useEffect(() => {
        const finishedIntent = readingIntent.current;
        if (!repeat || state.status !== "ended" || !finishedIntent) return;

        // 마지막 재생 상태가 반영된 다음 회차를 다시 시작한다. 종료나 언어 전환이 먼저 오면 취소한다.
        const restart = window.setTimeout(() => {
            if (readingIntent.current === finishedIntent) read("all", undefined, language);
        }, 0);
        return () => window.clearTimeout(restart);
    }, [language, read, repeat, state.status]);

    const segments = snapshot?.segments;
    const chapter = useMemo(() => {
        const readable = segments?.filter(segment => segment.plainJa.trim()) ?? [];
        const startLine = selectedStart ? readable.findIndex(segment => segment.id === selectedStart) : 0;
        const skippedSegments = Math.max(0, startLine);
        return { skippedSegments, plannedSegments: readable.length - skippedSegments };
    }, [segments, selectedStart]);

    return {
        ...state, ...chapter, language, rate, follow, repeat, read, prepareOpeningAudio, closeReader, setFollow, setRepeat,
        jumpToSentence: (id: string) => read("from", id, language),
        setLanguage,
        setRate: (value: number) => setRateState(Number.isFinite(value) ? Math.max(0.5, Math.min(2, value)) : 1),
        pause: () => player.current?.pause(),
        resume: () => { if (!sessionEnding.current) void player.current?.resume(); },
        stop: () => { readingIntent.current = null; player.current?.stop(); },
        seek: (seconds: number) => { if (!sessionEnding.current) player.current?.seek(seconds); },
        seekBy: (seconds: number) => { if (!sessionEnding.current) player.current?.seekBy(seconds); },
        skip: (delta: number) => { if (!sessionEnding.current) player.current?.skip(delta); },
        retry: () => { if (!sessionEnding.current) player.current?.retry(); },
    };
}

export type NovelReadAloud = ReturnType<typeof useNovelReadAloud>;
