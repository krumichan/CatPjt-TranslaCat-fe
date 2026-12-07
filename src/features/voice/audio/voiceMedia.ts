import type { VoiceChannel, VoiceMode } from "@/types/voice";

export type PreparedVoiceMedia = Partial<Record<VoiceChannel, MediaStream>>;

export type VoiceMediaErrorCode =
    | "MEDIA_DEVICE_UNSUPPORTED"
    | "MICROPHONE_PERMISSION"
    | "DISPLAY_PERMISSION"
    | "DISPLAY_AUDIO_REQUIRED";

export class VoiceMediaError extends Error {
    readonly code: VoiceMediaErrorCode;

    /** 권한 요청 흐름에서 판별할 오류 코드와 호출자가 표시할 진단 메시지를 보관한다. */
    constructor(code: VoiceMediaErrorCode, message: string) {
        super(message);
        this.name = "VoiceMediaError";
        this.code = code;
    }
}

function requireMediaDevices() {
    if (!navigator.mediaDevices?.getUserMedia) {
        throw new VoiceMediaError(
            "MEDIA_DEVICE_UNSUPPORTED",
            "MediaDevices API is unavailable.",
        );
    }
}

/** 브라우저 권한 요청을 시작한다. 호출이 취소되면 기다리던 결과를 거절하고 뒤늦게 받은 트랙도 해제한다. */
function requestStream(
    request: () => Promise<MediaStream>,
    signal?: AbortSignal,
): Promise<MediaStream> {
    signal?.throwIfAborted();

    // 권한 창 자체는 취소할 수 없다. 취소 뒤 늦게 받은 트랙도 반드시 반납한다.
    return new Promise((resolve, reject) => {
        const abort = () => reject(new DOMException("Voice preparation cancelled.", "AbortError"));
        signal?.addEventListener("abort", abort, { once: true });

        // 동기 예외나 브라우저 응답이 먼저 와도 정리할 수 있게 요청 호출 전에 취소 리스너를 연결한다.
        let requested: Promise<MediaStream>;
        try {
            requested = request();
        } catch (error) {
            signal?.removeEventListener("abort", abort);
            reject(error);
            return;
        }

        // 결과의 소유권을 넘기기 전 취소를 한 번 더 확인한다. 이미 취소됐으면 전달할 호출자가 없다.
        requested.then((stream) => {
            signal?.removeEventListener("abort", abort);
            if (signal?.aborted) {
                stopVoiceMediaStream(stream);
                abort();
                return;
            }

            resolve(stream);
        }, (error: unknown) => {
            signal?.removeEventListener("abort", abort);
            reject(error);
        });
    });
}

/** 음성 보정이 켜진 모노 마이크 스트림을 요청한다. 취소 사유는 유지하고 다른 요청 오류는 마이크 권한 오류로 매핑한다. */
async function requestMicrophone(signal?: AbortSignal): Promise<MediaStream> {
    requireMediaDevices();

    try {
        return await requestStream(
            () => navigator.mediaDevices.getUserMedia({
                audio: {
                    channelCount: 1,
                    echoCancellation: true,
                    noiseSuppression: true,
                    autoGainControl: true,
                },
                video: false,
            }),
            signal
        );
    } catch (error) {
        signal?.throwIfAborted();
        throw new VoiceMediaError(
            "MICROPHONE_PERMISSION",
            error instanceof Error ? error.message : "Microphone permission denied.",
        );
    }
}

/** 브라우저 화면 공유에서 오디오가 포함된 스트림만 넘긴다. 오디오가 빠진 공유는 직접 종료하고 오류로 반환한다. */
async function requestDisplayAudio(signal?: AbortSignal): Promise<MediaStream> {
    requireMediaDevices();

    if (!navigator.mediaDevices.getDisplayMedia) {
        throw new VoiceMediaError(
            "MEDIA_DEVICE_UNSUPPORTED",
            "getDisplayMedia is unavailable.",
        );
    }

    // 선택 창 거절은 권한 오류로 매핑한다. 선택된 스트림의 오디오 누락은 호출자가 구분할 수 있게 별도로 검사한다.
    let stream: MediaStream;
    try {
        stream = await requestStream(() => navigator.mediaDevices.getDisplayMedia({
            video: true,
            audio: true,
        }), signal);
    } catch (error) {
        signal?.throwIfAborted();
        throw new VoiceMediaError(
            "DISPLAY_PERMISSION",
            error instanceof Error ? error.message : "Display permission denied.",
        );
    }

    // 화면 트랙을 이미 받았으므로 오디오가 없을 때는 실패를 알리기 전에 공유 장치를 해제한다.
    if (stream.getAudioTracks().length === 0) {
        stopVoiceMediaStream(stream);
        throw new VoiceMediaError(
            "DISPLAY_AUDIO_REQUIRED",
            "The selected display source does not provide audio.",
        );
    }

    return stream;
}

/** 음성 모드에 해당하는 SELF·REMOTE 채널을 준비해 넘긴다.
 * 성공한 스트림은 호출자가 종료한다. 회의 모드에서 두 번째 장치 확보가 실패하면 먼저 얻은 공유 스트림을 닫는다.
 */
export async function prepareVoiceMedia(
    mode: VoiceMode,
    signal?: AbortSignal,
): Promise<PreparedVoiceMedia> {
    if (mode === "MIC") {
        return { SELF: await requestMicrophone(signal) };
    }

    if (mode === "MEDIA") {
        return { REMOTE: await requestDisplayAudio(signal) };
    }

    // 사용자 클릭의 활성화가 필요한 화면 공유부터 요청한다.
    const remote = await requestDisplayAudio(signal);

    // 첫 장치를 확보한 뒤에는 두 번째 요청의 거절과 취소 모두에서 첫 장치의 소유권을 회수한다.
    try {
        const self = await requestMicrophone(signal);
        return { SELF: self, REMOTE: remote };
    } catch (error) {
        stopVoiceMediaStream(remote);
        throw error;
    }
}

export function stopVoiceMediaStream(stream: MediaStream | undefined | null) {
    stream?.getTracks().forEach((track) => track.stop());
}

export function stopPreparedVoiceMedia(media: PreparedVoiceMedia) {
    Object.values(media).forEach((stream) => stopVoiceMediaStream(stream));
}
