export const VOICE_PCM_SAMPLE_RATE = 16_000;
export const VOICE_PCM_FRAME_DURATION_MS = 100;
export const VOICE_PCM_SAMPLES_PER_FRAME =
    (VOICE_PCM_SAMPLE_RATE * VOICE_PCM_FRAME_DURATION_MS) / 1000;

// 두 배열을 시간 순서대로 합친 복사본을 만든다. 한쪽이 비어도 호출자의 원본 배열을 공유하지 않는다.
function concatFloat32(
    left: Float32Array,
    right: Float32Array,
): Float32Array {
    if (left.length === 0) return right.slice();
    if (right.length === 0) return left.slice();

    const result = new Float32Array(left.length + right.length);
    result.set(left, 0);
    result.set(right, left.length);
    return result;
}

// 출력 위치를 입력 프레임의 위치로 역산해 선형 보간한 새 배열을 반환한다.
function resampleFrame(
    input: Float32Array,
    outputLength: number,
): Float32Array {
    if (input.length === outputLength) return input.slice();

    const output = new Float32Array(outputLength);
    const scale = input.length / outputLength;

    // 마지막 입력 뒤의 위치는 오른쪽 이웃을 끝에 고정해 프레임 경계를 넘지 않는다.
    for (let i = 0; i < outputLength; i += 1) {
        const position = i * scale;
        const leftIndex = Math.floor(position);
        const rightIndex = Math.min(leftIndex + 1, input.length - 1);
        const mix = position - leftIndex;
        const left = input[leftIndex] ?? 0;
        const right = input[rightIndex] ?? left;
        output[i] = left + (right - left) * mix;
    }

    return output;
}

// 모노 실수 진폭을 클리핑해 전송용 부호 있는 16비트 리틀 엔디안 바이트로 변환한다.
function floatToPcmS16Le(samples: Float32Array): ArrayBuffer {
    const buffer = new ArrayBuffer(samples.length * 2);
    const view = new DataView(buffer);

    // 음수와 양수의 16비트 한계가 다르므로 범위를 자른 후 부호별 크기를 적용한다.
    for (let i = 0; i < samples.length; i += 1) {
        const sample = Math.max(-1, Math.min(1, samples[i] ?? 0));
        const value = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
        view.setInt16(i * 2, Math.round(value), true);
    }

    return buffer;
}

/**
 * Browser AudioWorklet chunk size/sample rate is implementation dependent.
 * Source samples are first accumulated in 100ms windows and each window is
 * normalized to exactly 1600 PCM S16LE mono samples (16kHz x 100ms).
 */
export class VoicePcmFrameEncoder {
    private pending: Float32Array<ArrayBufferLike> = new Float32Array(0);
    private sourceSampleRate: number | null = null;

    /** 입력 샘플과 Hz 단위 샘플레이트를 받아 완성된 100ms 프레임만 돌려준다. 남은 샘플은 같은 샘플레이트의 다음 호출까지 보관한다. */
    push(input: Float32Array, sourceSampleRate: number): ArrayBuffer[] {
        if (sourceSampleRate <= 0) return [];

        // 샘플레이트가 바뀌면 다른 시간축의 잔여 샘플을 새 입력에 섞기 전에 폐기한다.
        if (
            this.sourceSampleRate !== null &&
            this.sourceSampleRate !== sourceSampleRate
        ) {
            this.pending = new Float32Array(0);
        }
        this.sourceSampleRate = sourceSampleRate;
        this.pending = concatFloat32(this.pending, input);

        // 입력 시간축에서 100ms를 결정한 뒤 출력 표준인 1,600개 샘플로 변환한다.
        const sourceSamplesPerFrame = Math.max(
            1,
            Math.round(
                (sourceSampleRate * VOICE_PCM_FRAME_DURATION_MS) / 1000,
            ),
        );
        const frames: ArrayBuffer[] = [];

        // 완성된 프레임부터 잘라 소모하고 모자란 꼬리는 다음 장치 콜백까지 남긴다.
        while (this.pending.length >= sourceSamplesPerFrame) {
            const sourceFrame = this.pending.slice(0, sourceSamplesPerFrame);
            this.pending = this.pending.slice(sourceSamplesPerFrame);
            frames.push(
                floatToPcmS16Le(
                    resampleFrame(sourceFrame, VOICE_PCM_SAMPLES_PER_FRAME),
                ),
            );
        }

        return frames;
    }

    reset() {
        this.pending = new Float32Array(0);
        this.sourceSampleRate = null;
    }
}
