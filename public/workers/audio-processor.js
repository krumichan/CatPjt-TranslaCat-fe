class AudioProcessor extends AudioWorkletProcessor {
    /** 첫 입력의 오디오 채널을 모노 프레임으로 보내고 입력 유무와 관계없이 Worklet을 유지한다. */
    process(inputs) {
        const input = inputs[0];
        if (input && input.length > 0) {
            // 탭 공유의 스테레오 음성을 모든 채널에서 모노로 합친다.
            const mono = new Float32Array(input[0].length);
            for (const channel of input) {
                for (let index = 0; index < mono.length; index += 1) {
                    mono[index] += (channel[index] ?? 0) / input.length;
                }
            }

            // 모든 채널을 합친 뒤 한 번만 전송해 이 콜백의 프레임 경계를 유지한다.
            this.port.postMessage(mono);
        }
        return true;
    }
}

registerProcessor('audio-processor', AudioProcessor);
