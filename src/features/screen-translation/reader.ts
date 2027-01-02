import { activeRules, intervals, type Rule } from "./regions";
import { CaptionStability, changedPixels } from "./captionStability";
import { groupLines, LocalWorker, type Line, type Phrase, type Token } from "./engine";
import { WORKER_PATH, type Region, type SourceLanguage } from "./model";

export type Source = HTMLVideoElement | ImageBitmap;

/** 동영상이 아직 준비되지 않은 동안은 0 크기로 보고 캡처를 보류한다. */
export function dimensions(source: Source) {
    return source instanceof HTMLVideoElement
        ? [source.videoWidth, source.videoHeight]
        : [source.width, source.height];
}

// 변화가 없는 프레임은 건너뛰고 작은 글자 변화 누락을 막기 위해 주기적으로 재검사한다.
function frameChanged(canvas: HTMLCanvasElement, source: Source, clip: number[], previous?: Uint8ClampedArray) {
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw Error("Canvas");
    const [x, y, w, h] = clip;
    context.drawImage(source, x, y, w, h, 0, 0, canvas.width, canvas.height);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;

    return !previous || changedPixels(previous, pixels) ? pixels : previous;
}

// 기본 사전의 읽기만 사용한다. 번역 결과를 특정 게임의 고정 번역으로 대체하지 않는다.
async function prepareDictionary(worker: LocalWorker, signal: AbortSignal) {
    const response = await fetch(`${WORKER_PATH}/assets/defaults.tsv`, { signal });
    if (!response.ok) throw Error("Dictionary");
    const entries: string[][] = [];
    for (const line of (await response.text()).split(/\r?\n/)) {
        const [word, reading] = line.split("\t");
        if (word && reading && !word.startsWith("#")) entries.push([word, reading]);
    }
    if (!entries.length) throw Error("Dictionary");
    await worker.call("init", entries);
}

/** 한 공유 세션 안에서 지정 영역과 전체 화면의 OCR을 따로 예약한다. */
export class Reader {
    private readonly controller = new AbortController();
    private ruby?: LocalWorker;
    private dictionary?: Promise<void>;
    private readonly ocr: LocalWorker[] = [];
    private readonly pending = new Set<ReturnType<typeof setTimeout>>();
    private generation = 0;
    private language?: SourceLanguage;
    private ready?: Promise<unknown>;
    private secondary?: Promise<unknown>;

    constructor(
        private readonly source: Source,
        private readonly update: (focus: boolean, items: Phrase[], id?: number) => void,
        private readonly onError: () => void,
    ) {}

    /** 일본어 원문과 번역문은 한 세션의 로컬 Kuromoji 사전을 공유한다. */
    async readings(lines: string[]): Promise<Token[][]> {
        if (!lines.length || this.controller.signal.aborted) return [];
        try {
            // 한국어만 읽을 때는 일본어 문장이 생길 때까지 사전을 요청하지 않는다.
            if (!this.ruby) {
                this.ruby = new LocalWorker("ruby");
                this.dictionary = prepareDictionary(this.ruby, this.controller.signal);
            }
            await this.dictionary;
            return await this.ruby.call<Token[][]>("read", lines);
        } catch {
            // 사전을 사용할 수 없어도 표시 가능한 원문과 번역문을 유지한다.
            return lines.map(line => [[line, ""]]);
        }
    }

    /** 새 영역의 결과에 이전 캡처가 섞이지 않도록 예약과 현재 세대를 무효화한다. */
    pause() {
        this.generation++;
        for (const timer of this.pending) clearTimeout(timer);
        this.pending.clear();
    }

    /** 지정 영역이 없을 때는 전체 화면을, 둘 다 사용할 때만 두 번째 워커를 준비한다. */
    scan(region: Region | null, whole: boolean, language: SourceLanguage, rules: Rule[] | null = null) {
        this.pause();
        const current = this.generation;
        const custom = rules && activeRules(rules);
        if (custom && !custom.length) return;

        // 언어별 인식기와 캐시를 함께 교체하고 공유 트랙과 일본어 사전은 그대로 둔다.
        if (!this.ready || this.language !== language) {
            for (const worker of this.ocr) worker.close();
            this.ocr.length = 0;
            this.secondary = undefined;
            this.language = language;
            this.ocr.push(new LocalWorker("ocr"));
            this.ready = this.ocr[0].call("init", { language });
        }

        if (region && whole && !this.secondary) {
            this.ocr[1] = new LocalWorker("ocr");
            this.secondary = this.ocr[1].call("init", { language });
        } else if ((!region || !whole) && this.secondary) {
            this.ocr.pop()?.close();
            this.secondary = undefined;
        }

        // 사용자 정의 영역은 한 워커만 순차 사용하고 전체 화면 경로는 예약하지 않는다.
        if (custom) {
            this.custom(current, custom, this.ocr[0], this.ready);
            return;
        }

        // 준비 직후 일시 정지되거나 공유가 종료된 경우 스캔을 재개하지 않는다.
        if (region) this.lane(current, region, null, this.ocr[0], this.ready);
        if (!region || whole) {
            this.lane(current, null, region, this.ocr[1] ?? this.ocr[0],
                this.secondary ? Promise.all([this.ready, this.secondary]) : this.ready);
        }
    }

    // 각 영역의 픽셀과 글자 안정화 상태를 다른 영역과 공유하지 않는다.
    private makeRead(current: number, region: Region | null, skip: Region | null, worker: LocalWorker, id?: number) {
        const canvas = document.createElement("canvas");
        canvas.width = 208;
        canvas.height = 56;
        let pixels: Uint8ClampedArray | undefined;
        let last = -Infinity;
        let previous = "";
        const stability = region && this.source instanceof HTMLVideoElement ? new CaptionStability() : null;
        const active = () => current === this.generation && !this.controller.signal.aborted;

        // OCR에 실제로 필요한 픽셀만 전달하고, 이전 영상에서 온 비트맵은 즉시 닫는다.
        return async () => {
            const [width, height] = dimensions(this.source);
            if (!width || !height) return;
            const box = region ?? { x: 0, y: 0, w: 1, h: 1 };
            // 선택 경계에 걸친 픽셀도 밖에서 들어오지 않도록 안쪽 정수 좌표로 잘라낸다.
            const left = Math.ceil(box.x * width);
            const top = Math.ceil(box.y * height);
            const clip = [left, top, Math.floor((box.x + box.w) * width) - left, Math.floor((box.y + box.h) * height) - top];
            if (clip[2] < 1 || clip[3] < 1) return;
            const next = frameChanged(canvas, this.source, clip, pixels);
            if (!stability?.recheck && pixels === next && performance.now() - last < (region ? 4500 : 10000)) return;
            pixels = next;
            last = performance.now();
            const [x, y, w, h] = clip;
            const im = await createImageBitmap(this.source, x, y, w, h);
            if (!active()) {
                im.close();
                return;
            }

            // 문구가 같으면 후리가나와 번역을 다시 요청하지 않는다.
            // 같은 그림이 있어도 서로 다른 영역의 OCR 캐시를 공유하지 않는다.
            const generation = id === undefined ? current : current + ":" + id;
            const result = await worker.call<{ lines: Line[] }>("read", { im, full: !region, skip, generation }, [im]);
            if (!active()) return;
            if (stability && !stability.accept(result.lines)) return;
            const lines = groupLines(result.lines, !!region);
            const key = JSON.stringify(lines);
            if (key === previous) return;
            const japanese = lines.filter(line => line.language === "ja");
            const tokens = await this.readings(japanese.map(line => line.text));
            if (!active()) return;
            previous = key;
            let tokenIndex = 0;
            this.update(!!region, lines.map(item => ({
                ...item,
                ruby: item.language === "ja" ? tokens[tokenIndex++] ?? [] : [],
            })), id);
        };
    }

    // 가장 오래 기다린 검사부터 실행한다. 첫 순회에는 느린 영역도 한 번씩 읽는다.
    private custom(current: number, rules: Rule[], worker: LocalWorker, ready: Promise<unknown>) {
        const jobs = rules.map(rule => ({
            read: this.makeRead(current, rule, null, worker, rule.id),
            period: intervals[rule.priority],
            due: -Infinity,
        }));
        const active = () => current === this.generation && !this.controller.signal.aborted;

        // 완료 뒤에만 다음 작업을 예약해 느린 OCR에서도 요청이 쌓이지 않게 한다.
        const tick = async () => {
            if (!active()) return;
            const job = jobs[0];
            await job.read();
            if (!active()) return;
            if (this.source instanceof HTMLVideoElement) {
                job.due = performance.now() + job.period;
                jobs.sort((a, b) => a.due - b.due);
            } else {
                jobs.shift();
            }

            if (!jobs.length) return;
            const timer = setTimeout(() => {
                this.pending.delete(timer);
                void tick().catch(fail);
            }, Math.max(0, jobs[0].due - performance.now()));
            this.pending.add(timer);
        };
        const fail = () => { if (active()) this.onError(); };
        void ready.then(tick).catch(fail);
    }

    // 한 경로에서는 읽기 작업이 끝난 다음에만 다음 프레임을 예약한다.
    private lane(
        current: number,
        region: Region | null,
        skip: Region | null,
        worker: LocalWorker,
        ready: Promise<unknown>,
    ) {
        const active = () => current === this.generation && !this.controller.signal.aborted;
        const fail = () => { if (active()) this.onError(); };
        const read = this.makeRead(current, region, skip, worker);

        // 고정 이미지는 한 번만 처리한다. 동영상은 인식 시간을 뺀 만큼만 기다린다.
        const tick = async () => {
            if (!active()) return;
            const started = performance.now();
            try {
                await read();
                if (!active() || !(this.source instanceof HTMLVideoElement)) return;
                const timer = setTimeout(() => {
                    this.pending.delete(timer);
                    void tick();
                }, Math.max(40, (region ? 240 : 2100) - (performance.now() - started)));
                this.pending.add(timer);
            } catch {
                fail();
            }
        };
        void ready.then(tick, fail);
    }

    /** 인식 캐시와 공유 영상은 세션 밖에 남기지 않는다. */
    close() {
        this.pause();
        this.controller.abort();
        this.ruby?.close();
        for (const worker of this.ocr) worker.close();
    }
}
