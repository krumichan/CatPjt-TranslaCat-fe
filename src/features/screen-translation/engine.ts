import { WORKER_PATH, type Device, type Language, type Region } from "./model";

type Pending = { finish: (result: unknown, error?: Error) => void };
type Adapter = { vendor?: string; architecture?: string; description?: string; fallback?: boolean };
export type EngineState = {
    mode: Device;
    adapter?: Adapter;
    layers: string;
    calls?: number;
    passes?: number;
};
export type Answer = EngineState & { answer: string; ms: number };
export type Token = [string, string];
export type Line = { language: Language; text: string; cx: number; cy: number; x: number; y: number; h: number };
export type Zone = "focus" | "chat" | "quest" | "center" | "other";
export type Translation = { text: string; ruby: Token[] };
export type Phrase = Translation & { zone: Zone; language: Language };

/** 같은 글자도 방향이 다르면 이전 결과와 합치지 않는다. */
export function phraseKey(phrase: Pick<Phrase, "language" | "text">) {
    return phrase.language + ":" + phrase.text;
}

/** 장치 감지와 실제 연산을 구분한다. 제출과 계산이 모두 관측된 요청만 인정한다. */
export function hasGpuWork(state: EngineState) {
    const device = state.adapter;
    const label = [device?.vendor, device?.architecture, device?.description].join(" ").trim();
    return state.mode === "gpu" && !!label && !device?.fallback &&
        !/swiftshader|llvmpipe|warp\b|software|lavapipe|basic render|softpipe/i.test(label) &&
        (state.calls ?? 0) > 0 && (state.passes ?? 0) > 0 && !/^0\//.test(state.layers);
}

/** 작업별 응답을 연결하고 종료 시 대기 중인 모든 요청과 타이머를 정리한다. */
export class LocalWorker {
    private worker: Worker;
    private serial = 0;
    private pending = new Map<number, Pending>();
    private closed = false;

    constructor(kind: "ocr" | "ruby" | "translator") {
        this.worker = new Worker(`${WORKER_PATH}/${kind}.js`, { type: "module" });
        this.worker.onmessage = ({ data }) => {
            this.pending.get(data.id)?.finish(data.value, data.error ? new Error(data.error) : undefined);
        };
        this.worker.onerror = () => this.close();
        this.worker.onmessageerror = () => this.close();
    }

    /** 전송한 이미지의 소유권은 OCR 워커로 넘어간다. */
    call<T>(action: string, data?: unknown, transfer: Transferable[] = []): Promise<T> {
        if (this.closed) return Promise.reject(new Error("Worker closed"));
        const id = ++this.serial;
        return new Promise<T>((resolve, reject) => {
            // 큰 모델의 준비가 중단되어도 다음 요청이 무한 대기하지 않게 한다.
            const timer = setTimeout(() => this.close(), action === "load" ? 300000 : 120000);
            const finish = (value: unknown, error?: Error) => {
                clearTimeout(timer);
                this.pending.delete(id);
                if (error) reject(error);
                else resolve(value as T);
            };

            // 동기 복제 실패와 비동기 응답이 같은 정리 경로를 사용한다.
            this.pending.set(id, { finish });
            try {
                this.worker.postMessage({ id, action, data }, transfer);
            } catch {
                finish(null, new Error("Transfer failed"));
            }
        });
    }

    /** 중복 해제를 허용한다. */
    close() {
        if (this.closed) return;
        this.closed = true;
        this.worker.terminate();
        for (const task of this.pending.values()) task.finish(null, new Error("Worker closed"));
    }
}

/** 픽셀 좌표를 영상 해상도와 독립적인 영역으로 바꾼다. 역방향 드래그도 허용한다. */
export function regionFrom(start: number[], end: number[]): Region {
    const clamp = (v: number) => Math.max(0, Math.min(1, v));
    const [x1, y1] = start.map(clamp);
    const [x2, y2] = end.map(clamp);
    return { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x1 - x2), h: Math.abs(y1 - y2) };
}

// 전체 화면의 대사와 주변 정보를 구분하고, 지정한 영역은 항상 우선한다.
function zoneFor({ cx, cy }: Line): Zone {
    if (cx < 0.41 && cy > 0.66) return "chat";
    if ((cx > 0.68 && cy > 0.16 && cy < 0.89) || (cx < 0.38 && cy < 0.21)) return "quest";
    if (cx > 0.21 && cx < 0.77 && cy > 0.21 && cy < 0.84) return "center";
    return "other";
}

/** 인접한 대사 줄만 합치고 같은 구역에 반복된 문구는 한 번만 표시한다. */
export function groupLines(lines: Line[], focus: boolean) {
    const output: Array<Pick<Phrase, "zone" | "text" | "language">> = [];
    let previous: Line | undefined;
    for (const line of lines) {
        const zone = focus ? "focus" : zoneFor(line);
        const last = output.at(-1);
        const adjacent = previous && last?.zone === zone && last.language === line.language &&
            (focus || zone === "center") &&
            line.y > previous.y + previous.h * 0.44 && line.y < previous.y + previous.h * 1.84 &&
            Math.abs(line.x - previous.x) < Math.max(line.h * 2, 30);
        const wrapped = previous && !/[。！？」…!?.]$/u.test(previous.text) &&
            (previous.text.length >= 13 || /[、のはにがるとをてでへも]$/u.test(previous.text));

        // 한국어 줄바꿈은 단어 경계를 보존하고, 인접한 다른 언어는 별도 번역 요청으로 남긴다.
        if (last && adjacent && wrapped) {
            last.text += (line.language === "ko" ? " " : "") + line.text;
        } else if (!output.some(item => item.zone === zone && phraseKey(item) === phraseKey(line))) {
            output.push({ zone, text: line.text, language: line.language });
        }
        previous = line;
    }
    return output;
}

/** 모델의 문맥을 넘을 수 있는 긴 도움말은 문장 경계를 우선해 분리한다. */
export function splitText(text: string, limit = 360) {
    if (!Number.isInteger(limit) || limit < 1) throw RangeError("Invalid limit");
    const chunks: string[] = [];
    let chunk = "";
    for (const unit of text.split(/(?<=[。！？])/u)) {
        const points = Array.from(unit);
        if (chunk && Array.from(chunk).length + points.length > limit) {
            chunks.push(chunk);
            chunk = "";
        }
        for (let pos = 0; pos < points.length; pos += limit) {
            if (pos + limit < points.length) chunks.push(points.slice(pos, pos + limit).join(""));
            else chunk += points.slice(pos).join("");
        }
    }
    if (chunk) chunks.push(chunk);
    return chunks;
}
