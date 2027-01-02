import type { apiClient } from "@/lib/apiClient";

import type { Answer, EngineState } from "./engine";
import type { Language } from "./model";

export type ServerSelection = {
    server: "basic" | "game";
    name: string;
    scope: string;
    login: string;
};

type Ticket = { generation: string; model: string };
type Result = { requestId: string; translatedText: string };

/** 현재 로그인 세션의 고정된 CPU 작업 하나만 요청한다. 실패한 명령은 재전송하지 않는다. */
export async function sendCpuCommand<T>(
    client: typeof apiClient,
    action: "load" | "translations" | "unload",
    body: object,
    login: string,
    signal: AbortSignal,
) {
    if (!login) throw Error("errorSession");
    const response = await client("/admin/screen-translation/" + action, {
        method: "POST", cache: "no-store", redirect: "error", referrerPolicy: "no-referrer",
        body: JSON.stringify(body), signal,
    }, login);
    if (response.status === 401 || response.status === 403) throw Error("serverDenied");
    if (action === "unload") {
        if (response.status === 204) return null;
        if (response.ok) throw Error("serverFailed");
    }

    // 서버 내부 오류 원문이나 요청 본문을 화면에 노출하지 않는다.
    const data = await response.json().catch(() => null);
    if (response.status === 409) {
        throw Error(data?.body?.errorCode === "MODEL_BUSY" ? "serverBusy" : "serverChanged");
    }
    if (!response.ok || !data?.body) throw Error("serverFailed");
    return data.body as T;
}

/** 관리자 한 명이 이번 공유에서 선택한 모델만 다룬다. OCR 이미지와 주변 문맥은 받지 않는다. */
export class ServerTranslator {
    // 같은 탭에서 방금 해제한 프로세스와 새 모델의 로드 요청이 경합하지 않도록 한다.
    private static releasing: Promise<unknown> = Promise.resolve();
    private readonly task = new AbortController();
    private generation?: string;
    private readonly selection: ServerSelection;
    private readonly client: typeof apiClient;

    /** 현재 로그인 세션을 검사하는 공용 API 클라이언트를 사용한다. */
    constructor(selection: ServerSelection, client: typeof apiClient) {
        this.selection = selection;
        this.client = client;
    }

    /** 초기화 요청에는 모델 이름만 포함하고, 발급받은 세대는 이 인스턴스 안에만 보존한다. */
    async load(): Promise<EngineState> {
        // 이전 해제를 기다리는 동안 취소된 선택은 서버로 보내지 않는다.
        await ServerTranslator.releasing;
        this.task.signal.throwIfAborted();

        const { server, login } = this.selection;
        const result = await sendCpuCommand<Ticket>(this.client, "load", { model: server }, login,
            AbortSignal.any([this.task.signal, AbortSignal.timeout(95_000)]));
        if (typeof result?.generation !== "string" || !result.generation || result.model !== server) throw Error("serverFailed");
        this.generation = result.generation;
        if (this.task.signal.aborted) {
            this.close();
            this.task.signal.throwIfAborted();
        }
        return { mode: "cpu", layers: "" };
    }

    /** 승인된 큐가 고른 한 문구만 전송하고 동일 요청 ID의 응답만 채택한다. */
    async run(text: string, sourceLanguage: Language): Promise<Answer> {
        this.task.signal.throwIfAborted();
        if (!this.generation) throw Error("serverChanged");
        const requestId = crypto.randomUUID();
        const started = performance.now();
        const result = await sendCpuCommand<Result>(this.client, "translations", {
            generation: this.generation, requestId, sourceLanguage, text,
        }, this.selection.login, AbortSignal.any([this.task.signal, AbortSignal.timeout(135_000)]));

        this.task.signal.throwIfAborted();
        if (result?.requestId !== requestId || !result.translatedText?.trim()) throw Error("serverFailed");
        return { mode: "cpu", layers: "", answer: result.translatedText, ms: performance.now() - started };
    }

    /** 새 전송을 차단한다. 사용 중이거나 탭이 닫혀 해제 요청이 실패하면 서버 유휴 정리가 처리한다. */
    close() {
        this.task.abort();
        const generation = this.generation;
        this.generation = undefined;
        if (generation) {
            ServerTranslator.releasing = sendCpuCommand(this.client, "unload", { generation },
                this.selection.login, AbortSignal.timeout(8_000)).catch(() => undefined);
        }
    }
}
