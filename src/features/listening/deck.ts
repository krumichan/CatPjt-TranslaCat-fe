import { findLine, nextStep, type Episode, type Mode, type Step } from "./model";

export type Frame = { index: number; step: Step; playing: boolean; failed: boolean; reply?: boolean; elapsedMs?: number };

/** 하나의 음원과 브라우저 음성을 순차 재생한다. 화면을 닫을 때 dispose로 해제해야 한다. */
export class Deck {
    private readonly audio: HTMLAudioElement | null;
    private utterance?: SpeechSynthesisUtterance;
    private version = 0;
    private previewing = false;
    private single = false;
    private timer?: number;
    private speed = 1;
    private mode: Mode = "normal";
    private loopEpisode = false;
    private frame: Frame;

    constructor(
        private readonly episode: Episode,
        index: number,
        private readonly report: (frame: Frame) => void,
        private readonly ended: () => void,
        sharedAudio?: HTMLAudioElement,
    ) {
        this.frame = { index, step: "original", playing: false, failed: false };
        this.audio = episode.audio ? sharedAudio ?? new Audio() : null;
        if (this.audio && episode.audio) {
            this.audio.preload = "metadata";
            this.audio.src = episode.audio;
        }
    }

    /** 개인 목록에서는 지정한 대사의 보조 단계가 끝나면 다음 표시로 넘긴다. */
    setSingle(value: boolean) {
        this.single = value;
    }

    /** 재생 위치를 바꾸지 않고 학습 방식과 속도, 회차 반복 여부를 갱신한다. */
    configure(mode: Mode, speed: number, loopEpisode = false) {
        this.mode = mode;
        this.speed = speed;
        this.loopEpisode = loopEpisode;
        if (this.audio && this.frame.step !== "slow") this.audio.playbackRate = speed;
    }

    // 다음 재생이 시작된 뒤 이전 음성의 종료 이벤트가 끼어들지 않도록 한다.
    private stop() {
        this.version += 1;
        window.clearInterval(this.timer);
        if (this.audio) {
            this.audio.onended = null;
            this.audio.onerror = null;
            this.audio.pause();
        }
        if (this.utterance) {
            this.utterance = undefined;
            window.speechSynthesis.cancel();
        }
    }

    /** 일시정지 이후 이어듣기는 파일 재생 위치를 유지하고 기기 음성은 대사부터 다시 읽는다. */
    pause(failed = false) {
        this.stop();
        this.frame = { ...this.frame, playing: false, failed };
        this.report(this.frame);
    }

    /** 도움 화면에서는 선택한 대사 한 개만 재생한다. */
    preview(index: number, slow: boolean) {
        this.play(index, slow ? "slow" : "original", false, true);
    }

    /** 대사를 직접 선택하면 그 대사의 첫 소리부터 시작한다. */
    play(index = this.frame.index, step: Step = "original", resume = false, preview = false, seekMs?: number) {
        const line = this.episode.lines[index];
        if (!line) return;
        this.stop();
        this.previewing = preview;
        const version = this.version;
        this.frame = { index, step, playing: true, failed: false };
        this.report(this.frame);

        // 재생 실패를 성공한 대사로 건너뛰지 않는다.
        const fail = () => {
            if (this.version === version) this.pause(true);
        };
        const complete = () => {
            if (this.version === version) this.advance();
        };
        const rate = step === "slow" ? 0.75 : this.speed;
        const audio = this.audio;
        if (!audio || step === "meaning") {
            this.speak(step === "meaning" ? line.ko : line.ja, step === "meaning" ? "ko-KR" : "ja-JP",
                rate, complete, fail);
            return;
        }

        // 일반 모드는 한 회차를 끊지 않고 재생한다. 다른 모드에서만 대사 끝을 가로챈다.
        audio.onended = () => {
            if (this.version !== version) return;
            if (!this.single && !this.previewing && this.mode === "normal") {
                this.frame = { ...this.frame, index: this.episode.lines.length - 1 };
            }
            complete();
        };
        audio.onerror = fail;
        if (!resume || audio.ended) audio.currentTime = (seekMs ?? line.startMs) / 1000;
        audio.playbackRate = rate;
        const sync = () => {
            if (this.version !== version || audio.seeking) return;
            const ms = audio.currentTime * 1000;
            const limited = this.single || this.previewing || this.mode !== "normal" || this.frame.step !== "original";
            if (limited && ms >= this.episode.lines[this.frame.index].endMs) {
                complete();
                return;
            }

            // 겹쳐 말한 짧은 맞장구도 해당 음성판의 시각표에 맞춰 별도로 표시한다.
            const current = limited ? this.frame.index : findLine(this.episode.lines, ms);
            const aside = this.episode.lines[current].response;
            const reply = !!aside && ms >= aside.startMs && ms < aside.endMs;
            const second = Math.floor(ms / 1000);
            if (current !== this.frame.index || reply !== !!this.frame.reply
                || second !== Math.floor((this.frame.elapsedMs ?? -1) / 1000)) {
                this.frame = { ...this.frame, index: current, reply, elapsedMs: ms };
                this.report(this.frame);
            }
        };
        this.timer = window.setInterval(sync, 45);
        audio.play().catch(fail);
    }

    // 대본 미리듣기와 한국어 뜻 듣기에만 기기의 합성 음성을 사용한다.
    private speak(text: string, lang: string, rate: number, done: () => void, fail: () => void) {
        if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return fail();
        const speech = new SpeechSynthesisUtterance(text);
        speech.lang = lang;
        speech.rate = rate;
        const voices = window.speechSynthesis.getVoices().filter((voice) => voice.lang.startsWith(lang.slice(0, 2)));
        const speaker = this.episode.lines[this.frame.index].speaker;
        speech.voice = (speaker === "蓮" ? voices[1] : undefined) ?? voices[0] ?? null;

        // 종료 전에 인스턴스를 유지하고 취소된 발화가 새 발화에 영향을 주지 않게 한다.
        this.utterance = speech;
        speech.onend = () => {
            if (this.utterance === speech) this.utterance = undefined;
            done();
        };
        speech.onerror = fail;
        window.speechSynthesis.speak(speech);
    }

    // 모드별 보조 단계를 마친 뒤 다음 대사 또는 회차로 이동한다.
    private advance() {
        if (this.previewing) return this.pause();
        const { index, step } = this.frame;
        const next = nextStep(this.mode, step);
        if (next) return this.play(index, next);
        if (this.single) {
            this.pause();
            if (this.audio) this.audio.currentTime = this.episode.lines[index].startMs / 1000;
            this.ended();
            return;
        }
        if (index + 1 < this.episode.lines.length) return this.play(index + 1);

        // 미리 듣기·복습 한 문장과 달리 회차 반복은 파일 맨 처음부터 다시 듣는다.
        if (this.loopEpisode) return this.play(0, "original", false, false, 0);

        this.frame = { ...this.frame, index: 0, step: "original", elapsedMs: 0, reply: false };
        if (this.audio) this.audio.currentTime = 0;
        this.pause();
        this.ended();
    }

    /** 구간 이동 시 새 대사를 찾고 일시정지 여부를 보존한다. */
    seek(ms: number) {
        if (!this.audio || !Number.isFinite(ms)) return;
        const lines = this.episode.lines;
        const target = Math.max(0, Math.min(ms, lines[lines.length - 1].endMs - 1));
        const index = findLine(lines, target);
        if (this.frame.playing) return this.play(index, "original", false, false, target);

        this.stop();
        this.audio.currentTime = target / 1000;
        this.frame = { index, playing: false, step: "original", failed: false, elapsedMs: target };
        this.report(this.frame);
    }

    /** 현재 상태를 기준으로 재생과 일시정지를 전환한다. */
    toggle() {
        if (this.frame.playing) this.pause();
        else this.play(this.frame.index, this.frame.step, !this.frame.failed && !!this.audio?.currentTime);
    }

    /** 예약된 이벤트와 네트워크 리소스를 해제한다. */
    dispose() {
        this.stop();
        if (this.audio) {
            this.audio.removeAttribute("src");
            this.audio.load();
        }
    }
}
