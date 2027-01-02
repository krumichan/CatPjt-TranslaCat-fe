import { useEffect, useLayoutEffect, useState } from "react";

import { matchedAnswers, nextBatch, type Usage } from "./areaAi";
import { areaUsage, translateArea } from "./areaService";
import type { Phrase, Token, Translation } from "./engine";
import type { Message, Text } from "./messages";
import type { TargetLanguage } from "./model";

type Options = {
    login: string;
    session: number;
    selected: boolean;
    settings: boolean;
    paused: boolean;
    focus: Phrase[];
    target: TargetLanguage;
    readJapanese: (text: string) => Promise<Token[]>;
    text: Text;
};

// 서버나 네트워크에서 넘어온 임의의 메시지는 사용자에게 노출하지 않는다.
function message(error: unknown): Message {
    const code = error instanceof Error ? error.message : "";
    if (code === "aiLong" || code === "aiLimit" || code === "aiRate" ||
        code === "aiDisabled" || code === "errorSession") return code;
    return "aiError";
}

// 영역·언어·원문이 그대로라면 새로 만든 화면 표시 객체도 같은 전송 대상으로 본다.
function sameInput(previous: Phrase[], next: Phrase[]) {
    return previous.length === next.length && previous.every((item, i) =>
        item.rule?.id === next[i].rule?.id && item.rule?.mode === next[i].rule?.mode &&
        item.zone === next[i].zone && item.language === next[i].language && item.text === next[i].text);
}

/** 승인한 공유 세션과 선택 영역에 한해 바뀐 원문을 순차 번역한다. 동의와 원문은 저장하지 않는다. */
export function useAreaAi({ login, session, selected, settings, paused, focus, target, readJapanese, text }: Options) {
    const scope = JSON.stringify([login, selected, session, target]);
    const [previous, setPrevious] = useState(scope);
    const [selectedLines, setSelectedLines] = useState(focus);
    const [approval, setApproval] = useState<AbortController | null>(null);
    const [answers, setAnswers] = useState<Map<string, Translation>>(new Map());
    const [usage, setUsage] = useState<Usage | null>(null);
    const [issue, setIssue] = useState<Message | null>(null);
    const [refresh, setRefresh] = useState(0);
    const [pending, setPending] = useState(false);
    const enabled = !!approval && selected;
    const visible = selected || settings;
    const exhausted = usage && !usage.unlimited &&
        (usage.remaining <= 0 || usage.attempts >= usage.requestLimit);

    // 채팅 등 다른 영역만 바뀔 때 AI의 450ms 대기 시간을 처음부터 다시 세지 않는다.
    if (scope !== previous || !sameInput(selectedLines, focus)) {
        setSelectedLines(focus);
    }

    // 공유 대상·영역·언어가 바뀌면 같은 화면 크기여도 동의와 이전 응답을 이어 쓰지 않는다.
    if (scope !== previous) {
        setPrevious(scope);
        setApproval(null);
        setAnswers(new Map());
        setIssue(null);
        setPending(false);
        setUsage(null);
    }
    useLayoutEffect(() => () => approval?.abort(), [approval]);

    // 설정이나 영역 선택에서는 사용량만 조회한다. 실패 후에는 재시도 대신 잔액을 대조한다.
    useEffect(() => {
        if (!visible) return;
        const task = new AbortController();
        void areaUsage(login, task.signal).then(snapshot => {
            if (!task.signal.aborted) setUsage(snapshot);
        }).catch(reason => {
            if (!task.signal.aborted) {
                setUsage(null);
                setIssue(message(reason));
            }
        });
        return () => task.abort();
    }, [login, visible, refresh, scope]);

    // 빠르게 바뀌는 대사는 대기 시간 안에 교체한다. 요청 중에는 추가 요청을 만들지 않는다.
    useEffect(() => {
        if (!approval || !selected || paused || pending || issue || !usage?.enabled) return;
        const { signal } = approval;
        const timer = setTimeout(async () => {
            if (signal.aborted) return;
            try {
                // 관리자도 요청 한 건의 4,000자 및 12개 구간 제한은 유지한다.
                const batch = nextBatch(selectedLines, target, answers, usage.unlimited ? 4000 : usage.remaining);
                if (!batch) return;
                if (!usage.unlimited && usage.attempts >= usage.requestLimit) throw Error("aiLimit");
                setPending(true);
                const result = await translateArea(login, signal, batch.request);
                if (signal.aborted) return;

                // 최신 화면에 보이는 키만 보드에서 참조한다. 일본어 읽기는 기기에서만 처리한다.
                const matched = matchedAnswers(batch, result);
                const next = new Map(answers);
                for (const [key, value] of matched) {
                    const ruby = batch.request.targetLanguage === "ja" ? await readJapanese(value) : [];
                    if (signal.aborted) return;
                    next.set(key, { text: value, ruby });
                    if (next.size > 500) next.delete(next.keys().next().value as string);
                }
                setAnswers(next);
                setUsage(result.usage);
                if (matched.size !== batch.entries.length) setIssue("aiPartial");
            } catch (reason) {
                if (!signal.aborted) {
                    setIssue(message(reason));
                    setRefresh(value => value + 1);
                }
            } finally {
                if (!signal.aborted) setPending(false);
            }
        }, 450);
        return () => clearTimeout(timer);
    }, [approval, selected, paused, pending, issue, usage, selectedLines, target, answers, login, readJapanese]);

    // 잔액 갱신은 전송을 재개하지 않는다. 오류 후 다시 켤 때도 명시적으로 동의를 받는다.
    function reload() {
        if (pending) return;
        setUsage(null);
        if (!enabled) setIssue(null);
        setRefresh(value => value + 1);
    }

    // 활성화는 현재 선택에만 적용하며 중단하면 예약 타이머와 응답을 모두 무효화한다.
    function toggle() {
        if (approval) {
            approval.abort();
            setApproval(null);
            setPending(false);
            setIssue(null);
            setAnswers(new Map());
            setUsage(null);
            setRefresh(value => value + 1);
        } else if (selected && usage?.enabled && !exhausted && !paused && window.confirm(text("aiConfirm"))) {
            setIssue(null);
            setApproval(new AbortController());
        }
    }

    return { enabled, answers, usage, issue, pending, exhausted, toggle, reload };
}
