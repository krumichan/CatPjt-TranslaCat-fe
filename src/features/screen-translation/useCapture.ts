import { activeRules, type Rule } from "./regions";
import { useCallback, useEffect, useRef, useState } from "react";

import type { Phrase, Token } from "./engine";
import type { Message } from "./messages";
import type { Region, SourceLanguage } from "./model";
import { Reader, type Source } from "./reader";

// 사용자가 닫은 화면은 영상 트랙과 이미지 참조를 모두 제거한다.
function releaseSource(source: Source | null) {
    if (source instanceof HTMLVideoElement) {
        const stream = source.srcObject as MediaStream | null;
        for (const track of stream?.getTracks() ?? []) track.stop();
        source.srcObject = null;
    } else {
        source?.close();
    }
}

/** 브라우저가 허용한 한 개의 화면 또는 정적 이미지를 소유한다. */
export function useCapture(whole: boolean, language: SourceLanguage) {
    const source = useRef<Source | null>(null);
    const reader = useRef<Reader | null>(null);
    const epoch = useRef(0);
    const [session, setSession] = useState(0);
    const [type, setType] = useState<"image" | "stream" | null>(null);
    const [area, setArea] = useState<Region | null>(null);
    const [paused, setPaused] = useState(false);
    const [waiting, setWaiting] = useState(false);
    const [choosing, setChoosing] = useState(false);
    const [error, setError] = useState<Message | null>(null);
    const [focus, setFocus] = useState<Phrase[]>([]);
    const [surrounding, setSurrounding] = useState<Phrase[]>([]);
    const [rules, setRules] = useState<Rule[] | null>(null);
    const [byArea, setByArea] = useState<Record<number, Phrase[]>>({});

    // 청크가 도착하는 순서와 무관하게 지정한 우선순위로 번역한다.
    const phrases = rules ? activeRules(rules).flatMap(rule =>
        (byArea[rule.id] ?? []).map(item => ({ ...item, rule }))) : [...focus, ...surrounding];

    // 권한 요청이 진행 중이어도 이전 세대에서 돌아온 화면을 무효화한다.
    const dispose = useCallback(() => {
        epoch.current++;
        reader.current?.close();
        reader.current = null;
        releaseSource(source.current);
        source.current = null;
    }, []);

    // 페이지 이동과 뒤로 가기 캐시 진입에서도 캡처와 모델의 화면 문맥을 끝낸다.
    const stop = useCallback(() => {
        dispose();
        setByArea({});
        setFocus([]);
        setSurrounding([]);
        setSession(s => s + 1);
        setArea(null);
        setRules(null);
        setType(null);
        setChoosing(false);
        setWaiting(false);
        setPaused(false);
    }, [dispose]);

    useEffect(() => {
        const onHide = () => stop();
        window.addEventListener("pagehide", onHide);
        return () => {
            window.removeEventListener("pagehide", onHide);
            dispose();
        };
    }, [dispose, stop]);

    // 공유 권한 요청 앞에는 비동기 모델 읽기를 두지 않는다.
    async function start(file?: File) {
        if (source.current || choosing) return;
        if (!file && !navigator.mediaDevices?.getDisplayMedia) {
            setError("noShare");
            return;
        }
        const ticket = ++epoch.current;
        setError(null);
        setChoosing(true);
        try {
            let next: Source;
            if (file) {
                next = await createImageBitmap(file);
            } else {
                // 지원 브라우저에서 공유 중 다른 탭으로 전환하는 선택지를 제외한다.
                const options = {
                    video: { frameRate: { ideal: 8, max: 12 } }, audio: false, surfaceSwitching: "exclude" as const,
                };
                const media = await navigator.mediaDevices.getDisplayMedia(options);
                const video = document.createElement("video");
                video.muted = true;
                video.playsInline = true;
                video.srcObject = media;
                media.getVideoTracks()[0].onended = () => {
                    if (ticket === epoch.current) stop();
                };
                next = video;
            }

            // 권한 창을 열어 둔 상태에서 경로가 바뀌면 늦게 도착한 트랙도 닫는다.
            if (ticket !== epoch.current) {
                releaseSource(next);
                return;
            }
            source.current = next;
            if (next instanceof HTMLVideoElement) {
                await next.play();
                const { videoWidth, videoHeight } = next;
                // 영상 크기가 달라지면 같은 비율이 다른 내용을 가리킬 수 있어 공유를 다시 받는다.
                next.onresize = () => {
                    if (ticket === epoch.current && (next.videoWidth !== videoWidth || next.videoHeight !== videoHeight)) {
                        stop();
                    }
                };
            }
            if (ticket !== epoch.current) return;
            setType(file ? "image" : "stream");
            setWaiting(true);
            const current = new Reader(next, (isFocus, lines, id) => {
                if (ticket !== epoch.current) return;
                if (id !== undefined) setByArea(old => ({ ...old, [id]: lines }));
                else (isFocus ? setFocus : setSurrounding)(lines);
                setWaiting(false);
            }, () => {
                if (ticket !== epoch.current) return;
                stop();
                setError("readError");
            });
            reader.current = current;
            current.scan(null, whole, language);
        } catch (reason) {
            if (ticket !== epoch.current) return;
            stop();
            if (!(reason instanceof DOMException && ["AbortError", "NotAllowedError"].includes(reason.name))) {
                setError("shareError");
            }
        } finally {
            if (epoch.current === ticket) setChoosing(false);
        }
    }

    // 영역 변경 시 이전 문구는 지우되, 같은 화면의 모델은 계속 사용한다.
    function crop(region: Region | null, includeWhole = whole, next: Rule[] | null = null) {
        setRules(next);
        setByArea({});
        setFocus([]);
        setSurrounding([]);
        setSession(s => s + 1);
        setArea(region);
        setWaiting(!paused && (!next || activeRules(next).length > 0));
        if (!paused) reader.current?.scan(region, includeWhole, language, next);
    }

    // 공유 권한을 다시 요청하지 않고 인식 언어만 교체한다. 정지한 화면은 사용자가 재개한다.
    function switchLanguage(next: SourceLanguage) {
        if (!reader.current) return;
        setByArea({});
        setFocus([]);
        setSurrounding([]);
        setSession(s => s + 1);
        setWaiting(!paused && (!rules || activeRules(rules).length > 0));
        if (!paused) reader.current.scan(area, whole, next, rules);
    }

    // 번역이 완료될 때에도 동일한 세션인 경우에만 사전에 접근한다.
    const readJapanese = useCallback(async (line: string): Promise<Token[]> => {
        const current = reader.current;
        if (!current) return [];
        const [tokens] = await current.readings([line]);
        return current === reader.current ? tokens ?? [] : [];
    }, []);

    // 재개 시 화면과 설정의 현재 언어를 적용한다.
    function togglePause() {
        if (paused) reader.current?.scan(area, whole, language, rules);
        else reader.current?.pause();
        setPaused(!paused);
    }

    return { type, rules, phrases, focus, source, session, paused, choosing, waiting, error, area, start, stop, crop, togglePause, switchLanguage, readJapanese };
}
