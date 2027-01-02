import catalog from "../../../public/workers/screen/v1/models.json" with { type: "json" };

import digests from "./digests.json" with { type: "json" };
import { WORKER_PATH, type ModelId } from "./model";

export type Model = (typeof catalog)[number] & { id: ModelId };
export const models = catalog as Model[];
export type Inventory = { current: number; previous: number };
export type Transfer = { bytes: number; checking: boolean };

const directory = "translacat-screen-v1";
const pinnedOrigin = process.env.NEXT_PUBLIC_SCREEN_MODEL_BASE_URL?.trim().replace(/\/+$/, "");
const blockSize = 32 * 1024 * 1024;

// 처음 배포한 버전만 파일명으로 저장했다. 파일명이 같아도 해시가 바뀌면 별도 공간을 사용한다.
const legacy = {
    basic: { file: "Hy-MT3-1.8B-Q4_K_M.gguf", sha256: "bae6e591103654ff43ef0de7d1492f6e6df1f955505f6bb2cc52e86fc399a942" },
    game: { file: "anyder-e2b-v0.1.Q5_K_M.gguf", sha256: "85c827ba8e36d4c7a2be12ce37d63084031af6232b69a8d84fe52cf26874cc31" },
    quality: { file: "Hy-MT3-7B-Q4_K_M.gguf", sha256: "e08a5098918c6615e1a84fbe714637237bfdc832e17761bdde4bb65878eb17c9" },
};

/** 출처 링크도 파일 검증에 사용한 공식 리비전을 가리킨다. */
export function officialUrl(model: Model) {
    return `https://huggingface.co/${model.repo}/resolve/${model.revision}/${model.file}?download=true`;
}

/** 설정 오류가 있으면 다른 서버로 요청하지 않는다. 미설정 시에만 공식 원본을 사용한다. */
export function modelUrl(model: Model, origin = pinnedOrigin) {
    if (!origin) return officialUrl(model);
    const url = new URL(origin);
    if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash ||
        !/^\/[A-Za-z0-9/_.-]*$/.test(url.pathname)) {
        throw Error("download");
    }
    return `${url.href.replace(/\/+$/, "")}/${model.sha256}/${model.file}`;
}

/** 기존 설치의 파일명과 이후 버전의 해시별 파일명을 구분한다. */
export function storageName(model: Model) {
    const initial = legacy[model.id];
    return model.sha256 === initial.sha256 ? initial.file : `${model.id}.${model.sha256}.gguf`;
}

// 이 서비스에서 생성한 해당 모델의 버전만 정리 대상으로 인정한다.
function belongsTo(model: Model, name: string) {
    return name === legacy[model.id].file ||
        (name.startsWith(model.id + ".") && /^[a-z]+\.[a-f0-9]{64}\.gguf$/.test(name));
}

// 화면, 문구, 계정 식별자는 이 디렉터리에 기록하지 않는다.
async function folder() {
    const root = await navigator.storage.getDirectory();
    return root.getDirectoryHandle(directory, { create: true });
}

// 브라우저 디렉터리를 한 번만 순회한다. 누락되거나 열 수 없는 파일은 사용 직전에 다시 확인한다.
async function entries(dir: FileSystemDirectoryHandle) {
    const files: string[] = [];
    const iterable = dir as FileSystemDirectoryHandle & { keys(): AsyncIterable<string> };
    for await (const name of iterable.keys()) files.push(name);
    return files;
}

/** 전체 저장 공간은 추정치다. 브라우저 저장소를 사용할 수 없어도 로컬 파일 열기는 허용한다. */
export async function inventory() {
    const items: Partial<Record<ModelId, Inventory>> = {};
    let free: number | undefined;
    try {
        const { quota, usage } = await navigator.storage.estimate();
        if (quota !== undefined && usage !== undefined) free = Math.max(0, quota - usage);
    } catch {
        // 용량 추정이 지원되지 않으면 실제 쓰기 결과로 판정한다.
    }

    try {
        const dir = await folder();
        for (const name of await entries(dir)) {
            const model = models.find(item => belongsTo(item, name));
            if (!model) continue;
            const file = await dir.getFileHandle(name).then(handle => handle.getFile()).catch(() => null);
            if (!file) continue;
            const item = items[model.id] ??= { current: 0, previous: 0 };
            if (name === storageName(model)) item.current = file.size;
            else item.previous += file.size;
        }
    } catch {
        // 비공개 창 등에서 OPFS 접근이 차단돼도 화면 읽기는 계속 지원한다.
    }
    const saved = models.filter(model => items[model.id]?.current === model.bytes).map(model => model.id);
    return { items, saved, free };
}

/** 현재 버전만 열며 파일 내용은 사용 전에 워커가 다시 검증한다. */
export async function stored(model: Model) {
    const handle = await (await folder()).getFileHandle(storageName(model)).catch(() => null);
    const file = await handle?.getFile();
    return file?.size === model.bytes ? file : null;
}

/** 삭제와 쓰기 사이의 탭 간 충돌을 막고, 대기 후 예기치 않은 재실행을 피한다. */
export async function exclusive<T>(model: Model, action: () => Promise<T>): Promise<T> {
    if (!navigator.locks) return action();
    return navigator.locks.request(directory + ":" + model.id, { ifAvailable: true }, lock => {
        if (!lock) throw Error("inUse");
        return action();
    });
}

/** 현재 버전과 이전 버전은 따로 지운다. 다른 모델과 사용자가 직접 선택한 원본은 건드리지 않는다. */
export async function forget(model: Model, previous: boolean) {
    const dir = await folder();
    for (const name of await entries(dir)) {
        if (!belongsTo(model, name)) continue;
        const isPrevious = name !== storageName(model);
        if (isPrevious !== previous) continue;
        await dir.removeEntry(name);
    }
}

/** 한 작업당 워커 하나만 사용하고 중지 시 파일 핸들이 닫힌 뒤에 호출자에게 제어권을 돌린다. */
export async function prepareModel(
    model: Model,
    signal: AbortSignal,
    progress: (state: Transfer) => void,
    file?: File,
): Promise<File> {
    signal.throwIfAborted();
    if (file && file.size !== model.bytes) throw Error("invalid");
    const url = file ? undefined : modelUrl(model);
    const worker = new Worker(`${WORKER_PATH}/download.mjs`, { type: "module" });
    const cancel = () => worker.postMessage({ cancel: true });
    signal.addEventListener("abort", cancel, { once: true });

    try {
        // 워커는 검증된 블록의 크기와 마지막 파일 참조만 전달한다.
        const result = await new Promise<File>((resolve, reject) => {
            worker.onerror = worker.onmessageerror = () => reject(Error("download"));
            worker.onmessage = ({ data }) => {
                if (data.error) reject(Error(data.error));
                else if (data.file) resolve(data.file);
                else progress(data);
            };
            worker.postMessage({
                directory, name: storageName(model), file, url, bytes: model.bytes,
                blockSize, hashes: digests[model.id],
            });
        });
        signal.throwIfAborted();
        return result.name === model.file ? result : new File([result], model.file);
    } finally {
        signal.removeEventListener("abort", cancel);
        worker.terminate();
    }
}
