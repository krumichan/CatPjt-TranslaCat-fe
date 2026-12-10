export type MicrophoneFailureReason =
    | "UNSUPPORTED"
    | "DENIED"
    | "NO_DEVICE"
    | "DEVICE_BUSY"
    | "TIMED_OUT"
    | "CANCELLED"
    | "UNKNOWN";

export class MicrophoneAccessError extends Error {
    readonly reason: MicrophoneFailureReason;

    /** 실패 분류와 표시용 설명을 오류에 저장한다. 호출자가 브라우저 종류와 무관하게 reason으로 대응할 수 있다. */
    constructor(reason: MicrophoneFailureReason, message: string) {
        super(message);
        this.name = "MicrophoneAccessError";
        this.reason = reason;
    }
}

/** 브라우저의 권한·입력 장치 오류를 앱의 실패 분류로 변환한다. 알 수 없는 값은 UNKNOWN이다. */
function mapMediaError(error: unknown): MicrophoneFailureReason {
    if (!(error instanceof DOMException)) {
        return "UNKNOWN";
    }

    switch (error.name) {
        case "NotAllowedError":
        case "SecurityError":
            return "DENIED";
        case "NotFoundError":
        case "DevicesNotFoundError":
            return "NO_DEVICE";
        case "NotReadableError":
        case "TrackStartError":
            return "DEVICE_BUSY";
        default:
            return "UNKNOWN";
    }
}

export function supportsAudioRecording(): boolean {
    return (
        typeof navigator !== "undefined" &&
        Boolean(navigator.mediaDevices?.getUserMedia) &&
        typeof MediaRecorder !== "undefined"
    );
}

/** 녹음 가능한 마이크 스트림을 요청한다. 기본 대기는 12초이고, 권한·장치 오류와 호출자 취소를 구분한다. */
export async function requestMicrophoneStream(options: {
    signal?: AbortSignal;
    timeoutMs?: number;
} = {}): Promise<MediaStream> {
    if (!supportsAudioRecording()) {
        throw new MicrophoneAccessError(
            "UNSUPPORTED",
            "Audio recording is not supported by this browser.",
        );
    }

    const { signal, timeoutMs = 12000 } = options;
    if (signal?.aborted) {
        throw new MicrophoneAccessError("CANCELLED", "Microphone request was cancelled.");
    }

    // 브라우저 권한 요청 자체는 취소할 수 없다. 화면 요청이 끝난 뒤 도착한 스트림은 호출자에게 전달하기 전에 닫는다.
    return new Promise<MediaStream>((resolve, reject) => {
        let settled = false;
        const cleanup = () => {
            clearTimeout(timer);
            signal?.removeEventListener("abort", onAbort);
        };
        const fail = (reason: MicrophoneFailureReason, message: string) => {
            if (settled) return;
            settled = true;
            cleanup();
            reject(new MicrophoneAccessError(reason, message));
        };

        // 권한 호출 전에 취소와 타임아웃을 등록해 먼저 끝난 결과만 호출자에게 전달한다.
        const onAbort = () => fail("CANCELLED", "Microphone request was cancelled.");
        signal?.addEventListener("abort", onAbort, { once: true });
        const timer = setTimeout(
            () => fail("TIMED_OUT", "Microphone permission is still pending."),
            timeoutMs,
        );
        let media: Promise<MediaStream>;
        try {
            media = navigator.mediaDevices.getUserMedia({
                audio: {
                    echoCancellation: true,
                    noiseSuppression: true,
                    autoGainControl: true,
                },
            });
        } catch (error) {
            fail(mapMediaError(error), error instanceof Error ? error.message : "Microphone access failed.");
            return;
        }
        void media.then((stream) => {
            if (settled) {
                stopMicrophoneStream(stream);
                return;
            }
            settled = true;
            cleanup();
            resolve(stream);
        }, (error: unknown) => fail(
            mapMediaError(error),
            error instanceof Error ? error.message : "Microphone access failed.",
        ));

        // 권한 요청과 취소 리스너 준비 사이에 이미 취소된 상태도 같은 경로로 정리한다.
        if (signal?.aborted) onAbort();
    });
}

export function stopMicrophoneStream(stream: MediaStream | null): void {
    stream?.getTracks().forEach((track) => track.stop());
}

/** 브라우저가 지원하는 선호 오디오 형식을 순서대로 찾는다. 후보가 없으면 브라우저 기본 형식을 쓸 수 있도록 undefined다. */
export function resolveRecorderMimeType(): string | undefined {
    const candidates = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/ogg;codecs=opus",
    ];

    return candidates.find((candidate) =>
        MediaRecorder.isTypeSupported(candidate),
    );
}

export function createMediaRecorder(stream: MediaStream): MediaRecorder {
    const mimeType = resolveRecorderMimeType();
    return mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
}

/** 브라우저가 보고한 마이크 권한을 읽는다. API 미지원이나 오류, 밀리초 제한 초과면 null을 반환한다. */
export async function queryMicrophonePermission(timeoutMs = 3000): Promise<PermissionState | null> {
    if (typeof navigator === "undefined" || !navigator.permissions?.query) {
        return null;
    }

    // 권한 조회가 응답하지 않아도 화면이 기다리는 시간을 제한하고 먼저 완료되면 타이머를 해제한다.
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
        const result = await Promise.race([
            navigator.permissions.query({ name: "microphone" as PermissionName }),
            new Promise<null>((resolve) => {
                timer = setTimeout(() => resolve(null), timeoutMs);
            }),
        ]);
        if (!result) return null;
        return result.state;
    } catch {
        return null;
    } finally {
        if (timer) clearTimeout(timer);
    }
}
