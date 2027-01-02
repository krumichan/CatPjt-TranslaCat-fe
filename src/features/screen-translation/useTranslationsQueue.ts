import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { apiClient } from "@/lib/apiClient";

import { hasGpuWork, LocalWorker, phraseKey, splitText, type Answer, type EngineState, type Phrase, type Token, type Translation } from "./engine";
import type { Device } from "./model";
import { ServerTranslator, type ServerSelection } from "./serverTranslator";

export type LoadedModel = { file: File; device: Device; name: string };

type ServerStatus = "serverReady" | "serverFailed" | "serverDenied" | "serverBusy" | "serverChanged";
type Status = ServerStatus | "idle" | "loading" | "ready" | "gpu" | "cpu" | "unknown" | "failed";
type Report = { status: Status; ms?: number; layers?: string };

// 실패한 서버 큐는 명시적으로 다시 선택할 때까지 원문을 전송하지 않는다.
function serverError(reason: unknown): ServerStatus {
    const code = reason instanceof Error ? reason.message : "";
    if (code === "serverBusy" || code === "serverChanged" || code === "serverDenied") return code;
    return "serverFailed";
}

/** 화면에서 사라진 대사는 건너뛰고 최신 지정 영역부터 순차 처리한다. */
export function useTranslationsQueue(
    model: LoadedModel | ServerSelection | null,
    phrases: Phrase[],
    session: number,
    paused: boolean,
    readJapanese: (text: string) => Promise<Token[]>,
) {
    const [report, setReport] = useState<Report>({ status: "idle" });
    const [answers, setAnswers] = useState<Map<string, Translation>>(new Map());
    const [previousSession, setPreviousSession] = useState(session);
    const [previousModel, setPreviousModel] = useState(model);
    if (previousModel !== model) {
        setPreviousModel(model);
        setReport({ status: model ? "loading" : "idle" });
        setAnswers(new Map());
    }
    if (previousSession !== session) {
        setPreviousSession(session);
        setAnswers(new Map());
    }
    const runtime = useRef<{
        cache: Map<string, Translation>;
        failures: Set<string>;
        active: boolean;
        ready: boolean;
        session: number;
        queue: Phrase[];
        pump: () => void;
    } | null>(null);

    // 모델 교체와 페이지 이탈 시 이전 워커와 결과 캐시를 모두 해제한다.
    useLayoutEffect(() => {
        if (!model) return;
        const worker = "server" in model ? new ServerTranslator(model, apiClient) : new LocalWorker("translator");
        const runtimeState = {
            cache: new Map<string, Translation>(), failures: new Set<string>(),
            active: false, ready: false, session: -1, queue: [] as Phrase[],
            pump: () => { void pump(); },
        };
        runtime.current = runtimeState;
        const current = () => runtime.current === runtimeState;

        // 인식이 계속 바뀌더라도 매 요청 직전에 최신 목록을 기준으로 다음 문장을 고른다.
        async function pump() {
            if (!current() || !runtimeState.ready || runtimeState.active) return;
            const { session: epoch, queue, cache, failures } = runtimeState;
            const next = queue.find(p => !cache.has(phraseKey(p)) && !failures.has(phraseKey(p)));
            if (!next) return;
            const key = phraseKey(next);
            runtimeState.active = true;
            const relevant = () => current() && runtimeState.session === epoch &&
                runtimeState.queue.some(p => phraseKey(p) === key);
            try {
                const parts: string[] = [];
                let total = 0;
                let last: Answer | undefined;
                for (const text of splitText(next.text)) {
                    if (!relevant()) return;
                    last = worker instanceof ServerTranslator
                        ? await worker.run(text, next.language)
                        : await worker.call<Answer>("run", { text, language: next.language });
                    total += last.ms;
                    parts.push(last.answer);
                }

                // 번역이 늦게 도착해도 공유 종료·영역 변경 전의 내용은 복원하지 않는다.
                if (!last || !relevant()) return;
                const translated = parts.join(next.language === "ko" ? "" : " ");
                const ruby = next.language === "ko" ? await readJapanese(translated) : [];
                if (!relevant()) return;
                cache.set(key, { text: translated, ruby });
                if (cache.size > 500) cache.delete(cache.keys().next().value as string);
                setAnswers(new Map(cache));
                setReport({
                    status: worker instanceof ServerTranslator ? "serverReady"
                        : last.mode === "cpu" ? "cpu" : hasGpuWork(last) ? "gpu" : "unknown",
                    ms: Math.round(total), layers: last.layers,
                });
            } catch (reason) {
                if (current() && worker instanceof ServerTranslator) {
                    runtimeState.ready = false;
                    worker.close();
                    setReport({ status: serverError(reason) });
                } else if (relevant()) {
                    failures.add(key);
                    setReport({ status: "failed" });
                }
            } finally {
                runtimeState.active = false;
                if (current()) runtimeState.pump();
            }
        }

        // 초기화 중에도 OCR과 후리가나는 독립적으로 계속 표시한다.
        const prepare = worker instanceof ServerTranslator ? worker.load()
            : worker.call<EngineState>("load", model);
        void prepare.then(state => {
            if (!current()) return;
            runtimeState.ready = true;
            setReport({ status: "ready", layers: state.layers });
            runtimeState.pump();
        }).catch(reason => {
            if (!current()) return;
            worker.close();
            setReport({ status: worker instanceof ServerTranslator ? serverError(reason) : "failed" });
        });
        return () => {
            runtime.current = null;
            worker.close();
            runtimeState.cache.clear();
            runtimeState.queue = [];
        };
    }, [model, readJapanese]);

    // 같은 모델을 유지한 채 공유 대상을 바꾸면 이전 원문의 참조도 비운다.
    useEffect(() => {
        const state = runtime.current;
        if (!state) return;
        if (state.session !== session) {
            state.cache.clear();
            state.failures.clear();
            state.session = session;
        }
        state.queue = paused ? [] : phrases;
        for (const text of state.failures) {
            if (!phrases.some(phrase => phraseKey(phrase) === text)) state.failures.delete(text);
        }
        state.pump();
    }, [model, phrases, paused, session]);

    // 새 세션과 엔진을 받아들이는 이벤트 안에서만 이전 UI 상태를 지운다.
    function reset(next?: LoadedModel | null) {
        if (runtime.current) {
            runtime.current.queue = [];
            runtime.current.cache.clear();
            runtime.current.session = -1;
        }
        setAnswers(new Map());
        if (next !== undefined) setReport({ status: next ? "loading" : "idle" });
    }

    return { report, answers, reset };
}
