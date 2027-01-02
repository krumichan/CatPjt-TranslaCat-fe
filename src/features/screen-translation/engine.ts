import type { Rule } from "./regions";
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
export type Line = { language: Language; text: string; cx: number; cy: number; x: number; y: number; h: number; score?: number };
export type Zone = "focus" | "chat" | "quest" | "center" | "other";
export type Translation = { text: string; ruby: Token[] };
export type Phrase = Translation & { zone: Zone; language: Language; rule?: Rule };

/** 같은 글자도 영역이나 방향이 다르면 이전 결과와 합치지 않는다. */
export function phraseKey(phrase: Pick<Phrase, "language" | "text" | "rule">) {
    return (phrase.rule ? phrase.rule.id + ":" : "") + phrase.language + ":" + phrase.text;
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

// 이미 마친 대사나 다음 화자의 이름표를 줄바꿈으로 이어 붙이지 않는다.
function continues(previous: Line, next: Line, zone: Zone) {
    if (zone !== "focus" && zone !== "center") return false;
    if (previous.language !== next.language || previous.text === next.text) return false;
    if (/[。！？」』…!?.:：]$/u.test(previous.text) || /^[「『【〔\[]/u.test(next.text)) return false;

    // 이름이나 작은 후리가나와 본문을 구분하고 같은 열에서 이어지는 행만 허용한다.
    const scale = next.h / previous.h;
    const dy = (next.y - previous.y) / previous.h;
    if (scale < 0.68 || scale > 1.48 || dy < 0.5 || dy > 1.84) return false;
    if (Math.abs(next.x - previous.x) >= Math.max(next.h * 2, 30)) return false;
    return previous.text.length >= 13 || (previous.language === "ja"
        ? /[、のはにがるとをてでへも]$/u.test(previous.text)
        : /(?:[,，]|[을를은는에와과]|에서|하고|지만|면서|해서|에게)$/u.test(previous.text));
}

/** 줄바꿈을 먼저 복원한 뒤 같은 구역에서 한 문장이 두 번 표시되는 경우만 제거한다. */
export function groupLines(lines: Line[], focus: boolean) {
    const grouped: Array<Pick<Phrase, "zone" | "text" | "language">> = [];
    let previous: Line | undefined;
    for (const line of lines) {
        const zone = focus ? "focus" : zoneFor(line);
        const last = grouped.at(-1);
        if (last && last.zone === zone && previous && continues(previous, line, zone)) {
            last.text += (line.language === "ko" ? " " : "") + line.text;
        } else {
            grouped.push({ zone, text: line.text, language: line.language });
        }
        previous = line;
    }

    // 중복 행을 먼저 버리면 그 행의 뒷부분이 무관한 앞 문장과 합쳐질 수 있다.
    const seen = new Set<string>();
    return grouped.filter(item => {
        const key = item.zone + ":" + phraseKey(item);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });
}

// 소수점과 진행 수치 내부는 피하고 종결 기호, 쉼표, 띄어쓰기 순으로 절단점을 고른다.
function boundary(points: string[], start: number, end: number) {
    const middle = start + Math.floor((end - start) / 2);
    let soft = 0;
    let space = 0;
    for (let pos = end; pos > start; pos--) {
        const char = points[pos - 1];
        if (/[。！？!?…]/u.test(char) || (char === "." && !/\d/u.test(points[pos]))) return pos;
        if (pos > middle) {
            if (!soft && /[、,，]/u.test(char) && !/\d/u.test(points[pos])) soft = pos;
            if (!space && /\s/u.test(char)) space = pos;
        }
    }
    return soft || space || end;
}

/** 긴 도움말은 한일 문장 경계를 우선하며 모든 코드 포인트를 원래 순서대로 보존한다. */
export function splitText(text: string, limit = 360) {
    if (!Number.isInteger(limit) || limit < 1) throw RangeError("Invalid limit");
    const points = Array.from(text);
    const chunks: string[] = [];
    let start = 0;
    while (start < points.length) {
        const end = start + limit < points.length ? boundary(points, start, start + limit) : points.length;
        chunks.push(points.slice(start, end).join(""));
        start = end;
    }
    return chunks;
}
