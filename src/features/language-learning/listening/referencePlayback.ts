import { createLazyAudioResource } from "@/features/language-learning/common/lazyAudioResource";

type Start = { rate: 1 | 0.75; resumed: boolean };

/** 문항별로 음원과 재생 시도를 관리한다. 브라우저가 재생을 허용한 뒤에만 시작을 알린다. */
export function createReferencePlayback(fetchAudio: (signal: AbortSignal) => Promise<Blob>) {
    let controller: AbortController | null = null;
    let release: (() => void) | null = null;
    let audio: HTMLAudioElement | null = null;
    let starting = false;
    let startedRate: Start["rate"] | null = null;
    const resource = createLazyAudioResource({
        fetchBlob: () => fetchAudio(controller!.signal),
    });

    // 문항 이동 시 다운로드와 재생을 모두 멈춘다. 지연된 play 응답도 이전 세대로 남겨 둔다.
    const stop = () => {
        controller?.abort();
        controller = null;
        audio?.pause();
        audio = null;
        startedRate = null;
        starting = false;
        release?.();
        release = null;
    };

    // 같은 문항에서 재생을 다시 시도할 수 있도록 취소된 요청과 별도 세대를 연다.
    const activate = () => {
        controller = new AbortController();
        release = resource.activate();
        return stop;
    };

    // 재생 중 문항을 건너뛰면 이동 요청이 실패해도 이전의 음성을 자동 재생하지 않는다.
    const cancel = () => {
        stop();
        activate();
    };

    // 중복 클릭은 하나의 재생으로 처리한다. 같은 속도의 이어 듣기는 점수 이벤트를 만들지 않는다.
    const play = async (
        element: HTMLAudioElement,
        slow: boolean,
        onStarted: (start: Start) => void,
        onFailure: () => void,
    ) => {
        const current = controller;
        if (!current || starting) return false;
        starting = true;

        try {
            await resource.load();
            if (current.signal.aborted) return false;
            const { url } = resource.getSnapshot();
            if (!url) throw new Error("Listening audio unavailable");

            // pause 이후 src를 다시 지정하면 처음부터 재생되므로 같은 음원은 그대로 사용한다.
            const rate = slow ? 0.75 : 1;
            const resumed = audio === element && element.src === url && !element.ended && startedRate === rate;
            audio = element;
            if (element.src !== url) element.src = url;
            if (element.ended) element.currentTime = 0;
            element.playbackRate = rate;
            await element.play();
            if (current.signal.aborted) return false;

            startedRate = rate;
            onStarted({ rate, resumed });
            return true;
        } catch {
            if (!current.signal.aborted) onFailure();
            return false;
        } finally {
            if (!current.signal.aborted) starting = false;
        }
    };

    return {
        subscribe: resource.subscribe,
        getSnapshot: resource.getSnapshot,
        getServerSnapshot: resource.getServerSnapshot,
        activate,
        cancel,
        play,
    };
}
