import type { Page } from "@playwright/test";

export type SpeakingMicrophoneMockMode =
    | "granted"
    | "denied"
    | "unsupported"
    | "no-device"
    | "busy";

/** 브라우저 페이지가 뜨기 전에 지정 마이크 권한과 모의 녹음기를 등록한다. 실제 장치 없이 녹음과 종료 이벤트를 시험한다. */
export async function mockSpeakingMediaRecorder(
    page: Page,
    mode: SpeakingMicrophoneMockMode = "granted",
) {
    await page.addInitScript(({ microphoneMode }) => {
        const permissionState =
            microphoneMode === "granted"
                ? "granted"
                : microphoneMode === "denied"
                    ? "denied"
                    : "prompt";

        Object.defineProperty(navigator, "permissions", {
            configurable: true,
            value: {
                query: async () => ({ state: permissionState }),
            },
        });

        if (microphoneMode === "unsupported") {
            Object.defineProperty(navigator, "mediaDevices", {
                configurable: true,
                value: undefined,
            });
            Object.defineProperty(window, "MediaRecorder", {
                configurable: true,
                value: undefined,
            });
            return;
        }

        const track = { stop: () => undefined };
        Object.defineProperty(navigator, "mediaDevices", {
            configurable: true,
            value: {
                getUserMedia: async () => {
                    if (microphoneMode === "denied") {
                        throw new DOMException(
                            "Permission denied",
                            "NotAllowedError",
                        );
                    }
                    if (microphoneMode === "no-device") {
                        throw new DOMException(
                            "No audio input device",
                            "NotFoundError",
                        );
                    }
                    if (microphoneMode === "busy") {
                        throw new DOMException(
                            "Audio input device is busy",
                            "NotReadableError",
                        );
                    }
                    return { getTracks: () => [track] };
                },
            },
        });

        class MockMediaRecorder extends EventTarget {
            static isTypeSupported() {
                return true;
            }

            state = "inactive";
            mimeType = "audio/webm";

            constructor(
                public stream: unknown,
                public options?: unknown,
            ) {
                super();
            }

            start() {
                this.state = "recording";
            }

            /** 녹음 중일 때 마지막 조각을 내보내고 정지 상태 및 stop 이벤트를 반영한다. */
            stop() {
                if (this.state === "inactive") return;

                this.dispatchEvent(
                    new MessageEvent("dataavailable", {
                        data: new Blob(["mock-audio"], {
                            type: "audio/webm",
                        }),
                    }),
                );

                // 마지막 데이터가 먼저 도착해야 호출자가 종료 이벤트에서 완성된 Blob을 만들 수 있다.
                this.state = "inactive";
                this.dispatchEvent(new Event("stop"));
            }
        }

        Object.defineProperty(window, "MediaRecorder", {
            configurable: true,
            value: MockMediaRecorder,
        });
        Object.defineProperty(URL, "createObjectURL", {
            configurable: true,
            value: () => "blob:mock-speaking-audio",
        });
        Object.defineProperty(URL, "revokeObjectURL", {
            configurable: true,
            value: () => undefined,
        });
    }, { microphoneMode: mode });
}
