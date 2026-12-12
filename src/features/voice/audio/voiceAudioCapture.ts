import { VoicePcmFrameEncoder } from "@/features/voice/audio/voicePcm";
import { VoiceInputMonitor, type VoiceInputActivity } from "@/features/voice/audio/voiceInputMonitor";

export interface VoiceAudioCapture {
    pause(): void;
    resume(): void;
    stop(): Promise<void>;
}

interface StartVoiceAudioCaptureOptions {
    stream: MediaStream;
    reduceLowFrequencyNoise?: boolean;
    onFrame: (frame: ArrayBuffer) => void;
    onInputActivity?: (activity: VoiceInputActivity) => void;
    signal?: AbortSignal;
}

/** 유효한 입력 트랙을 받아 PCM 프레임과 입력 상태 콜백을 연결한다. 시작이 실패하면 만든 노드를 정리하고 오류를 그대로 던진다. */
export async function startVoiceAudioCapture({
    stream,
    reduceLowFrequencyNoise = false,
    onFrame,
    onInputActivity,
    signal,
}: StartVoiceAudioCaptureOptions): Promise<VoiceAudioCapture> {
    signal?.throwIfAborted();
    const audioTracks = stream.getAudioTracks();
    if (audioTracks.length === 0 || audioTracks.every((track) => track.readyState === "ended")) {
        throw new Error("Voice audio stream has no live audio track.");
    }

    // 초기화 중 어느 단계에서 실패해도 이미 만든 자원과 이벤트 구독을 해제한다.
    const audioContext = new AudioContext({ sampleRate: 16_000 });
    const encoder = new VoicePcmFrameEncoder();
    const monitor = new VoiceInputMonitor();
    let source: MediaStreamAudioSourceNode | undefined;
    let highPass: BiquadFilterNode | undefined;
    let processor: AudioWorkletNode | undefined;
    let mute: GainNode | undefined;
    let timer: ReturnType<typeof setInterval> | undefined;
    let active = true;
    let stopped = false;

    const stop = async () => {
        if (stopped) return;
        stopped = true;
        active = false;
        clearInterval(timer);
        encoder.reset();
        signal?.removeEventListener("abort", abort);
        audioTracks.forEach((track) => {
            track.removeEventListener("ended", ended);
            track.removeEventListener("mute", reportActivity);
            track.removeEventListener("unmute", reportActivity);
        });
        if (processor) processor.port.onmessage = null;
        source?.disconnect();
        highPass?.disconnect();
        processor?.disconnect();
        mute?.disconnect();
        if (audioContext.state !== "closed") await audioContext.close();
    };
    const abort = () => { void stop().catch(() => undefined); };
    const ended = () => {
        if (stopped || !audioTracks.every((track) => track.readyState === "ended")) return;
        onInputActivity?.({ status: "ENDED", level: 0 });
        void stop().catch(() => undefined);
    };
    const reportActivity = () => {
        if (stopped) return;
        const liveTracks = audioTracks.filter((track) => track.readyState !== "ended");
        const activity = monitor.sample(Date.now());
        onInputActivity?.(liveTracks.every((track) => track.muted)
            ? { status: "MUTED", level: 0 }
            : activity);
    };

    signal?.addEventListener("abort", abort, { once: true });
    audioTracks.forEach((track) => {
        track.addEventListener("ended", ended);
        track.addEventListener("mute", reportActivity);
        track.addEventListener("unmute", reportActivity);
    });

    try {
        if (audioContext.state === "suspended") await audioContext.resume();
        signal?.throwIfAborted();
        await audioContext.audioWorklet.addModule("/workers/audio-processor.js");
        signal?.throwIfAborted();
        if (stopped) throw new Error("Voice input ended during initialization.");


        // Worklet이 로드되고 취소되지 않은 상태에서만 입력을 연결한 뒤 무음 출력 경로를 만든다.
        source = audioContext.createMediaStreamSource(new MediaStream(audioTracks));
        processor = new AudioWorkletNode(audioContext, "audio-processor");
        mute = audioContext.createGain();
        mute.gain.value = 0;

        // 역압으로 전송을 멈춰도 입력 미터는 계속 갱신한다. 무음 역시 서버 VAD로 보낸다.
        processor.port.onmessage = (event: MessageEvent<unknown>) => {
            if (stopped || !(event.data instanceof Float32Array)) return;

            monitor.push(event.data);
            if (!active) return;

            encoder.push(event.data, audioContext.sampleRate).forEach(onFrame);
        };
        // 시스템 오디오의 진동·바람이 PCM과 입력 미터를 지배하지 않도록 저역만 부드럽게 감쇠한다.
        // 브라우저 필터는 기존 프레임을 그대로 처리하므로 별도의 음성 버퍼가 필요 없다.
        if (reduceLowFrequencyNoise) {
            highPass = audioContext.createBiquadFilter();
            highPass.type = "highpass";
            highPass.frequency.value = 75;
            highPass.Q.value = -3.01;
            source.connect(highPass).connect(processor);
        } else {
            source.connect(processor);
        }
        processor.connect(mute);
        mute.connect(audioContext.destination);
        timer = setInterval(reportActivity, 250);
        reportActivity();


        // 연결과 입력 상태 보고를 시작한 뒤에만 중지·재개·해제 핸들을 반환한다.
        return {
            pause() {
                active = false;
                encoder.reset();
            },
            resume() {
                if (!stopped) active = true;
            },
            stop,
        };
    } catch (error) {
        await stop().catch(() => undefined);
        throw error;
    }
}
