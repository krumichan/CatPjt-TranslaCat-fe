import type { ModelId } from "./model";
import digests from "./digests.json" with { type: "json" };

export const models = [
    {
        "id": "basic",
        "name": "Hy-MT3 1.8B",
        "file": "Hy-MT3-1.8B-Q4_K_M.gguf",
        "repo": "tencent/Hy-MT3-1.8B-GGUF",
        "size": 1.35,
        "bytes": 1348432160,
        "sha256": "bae6e591103654ff43ef0de7d1492f6e6df1f955505f6bb2cc52e86fc399a942"
    },
    {
        "id": "game",
        "name": "Anyder E2B",
        "file": "anyder-e2b-v0.1.Q5_K_M.gguf",
        "repo": "sappho192/anyder-e2b-v0.1",
        "size": 3.01,
        "bytes": 3011133152,
        "sha256": "85c827ba8e36d4c7a2be12ce37d63084031af6232b69a8d84fe52cf26874cc31"
    },
    {
        "id": "quality",
        "name": "Hy-MT3 7B",
        "file": "Hy-MT3-7B-Q4_K_M.gguf",
        "repo": "tencent/Hy-MT3-7B-GGUF",
        "size": 5.15,
        "bytes": 5145531232,
        "sha256": "e08a5098918c6615e1a84fbe714637237bfdc832e17761bdde4bb65878eb17c9"
    }
] as const;
export type Model = (typeof models)[number];

const blockSize = 32 * 1024 * 1024;
const pinnedOrigin = process.env.NEXT_PUBLIC_SCREEN_MODEL_BASE_URL?.replace(/\/+$/, "");

/** 배포용 파일 서버가 설정되면 해시별 경로를 사용하고, 아니면 공식 배포처를 사용한다. */
export function modelUrl(model: Model) {
    if (pinnedOrigin && pinnedOrigin.startsWith("https://")) {
        return `${pinnedOrigin}/${model.sha256}/${model.file}`;
    }
    return `https://huggingface.co/${model.repo}/resolve/main/${model.file}?download=true`;
}

// OPFS에는 공용 모델 파일만 보관한다. 계정 정보와 인식 결과는 포함하지 않는다.
async function folder() {
    const root = await navigator.storage.getDirectory();
    return root.getDirectoryHandle("translacat-screen-v1", { create: true });
}

/** 저장된 파일은 길이를 확인한 뒤 반환한다. 사용 직전에는 분할 검증도 거친다. */
export async function stored(model: Model): Promise<File | null> {
    try {
        const handle = await (await folder()).getFileHandle(model.file);
        const file = await handle.getFile();
        return file.size === model.bytes ? file : null;
    } catch {
        return null;
    }
}

/** 다른 페이지의 파일은 삭제하지 않고 선택한 모델만 제거한다. */
export async function forget(model: Model) {
    await (await folder()).removeEntry(model.file);
}

type Progress = (percent: number) => void;

/** 전체 SHA-256을 확인한 공식 파일에서 만든 32 MiB 단위 해시와 비교한다. */
export async function verifyBlock(bytes: Uint8Array<ArrayBuffer>, expected: string) {
    const hash = await crypto.subtle.digest("SHA-256", bytes);
    if (btoa(String.fromCharCode(...new Uint8Array(hash))) !== expected) throw Error("invalid");
}

/** 검증을 통과한 블록만 순서대로 기록한다. 7B도 전체 파일을 메모리에 복사하지 않는다. */
export async function consumeModel(
    model: Pick<Model, "bytes"> & { id: ModelId },
    input: ReadableStream<Uint8Array>,
    signal: AbortSignal,
    progress: Progress,
    destination?: FileSystemWritableFileStream,
) {
    const reader = input.getReader();
    const hashes = digests[model.id];
    const block = new Uint8Array(Math.min(model.bytes, blockSize));
    let written = 0;
    let used = 0;
    let index = 0;
    const cancel = () => { void reader.cancel().catch(() => undefined); };
    signal.addEventListener("abort", cancel, { once: true });

    try {
        // 네트워크와 로컬 파일이 서로 다른 크기로 전달하는 데이터를 같은 경계에 맞춘다.
        while (written < model.bytes) {
            signal.throwIfAborted();
            const { done, value } = await reader.read();
            if (done || value.length + written + used > model.bytes) throw Error("invalid");
            let offset = 0;
            while (offset < value.length) {
                const length = Math.min(model.bytes - written, blockSize);
                const take = Math.min(length - used, value.length - offset);
                block.set(value.subarray(offset, offset + take), used);
                used += take;
                offset += take;
                if (used !== length) continue;

                // 검증이 끝날 때까지 같은 버퍼를 재사용하지 않는다.
                const bytes = block.subarray(0, used);
                await verifyBlock(bytes, hashes[index++]);
                signal.throwIfAborted();
                if (destination) await destination.write(bytes);
                written += used;
                used = 0;
                progress(Math.floor(written * 100 / model.bytes));
            }
        }

        if (index !== hashes.length || !(await reader.read()).done) throw Error("invalid");
        signal.throwIfAborted();
    } finally {
        signal.removeEventListener("abort", cancel);
        await reader.cancel().catch(() => undefined);
        reader.releaseLock();
    }
}

/** 파일을 선택하면 복사 없이 열고, 다운로드 시에는 검증이 완료되어야 OPFS에 반영한다. */
export async function prepareModel(
    model: Model,
    signal: AbortSignal,
    progress: Progress,
    file?: File,
): Promise<File> {
    if (file) {
        if (file.size !== model.bytes) throw Error("invalid");
        await consumeModel(model, file.stream(), signal, progress);
        return file.name === model.file ? file : new File([file], model.file);
    }

    // 용량이 부족한 브라우저에서도 이미 받은 GGUF의 직접 열기는 지원한다.
    if (!navigator.storage?.getDirectory) throw Error("storage");
    const quota = await navigator.storage.estimate();
    if ((quota.quota ?? Infinity) - (quota.usage ?? 0) < model.bytes) throw Error("storage");
    const dir = await folder();
    const handle = await dir.getFileHandle(model.file, { create: true });
    const writer = await handle.createWritable();

    // 실패한 다운로드는 기존 정상 파일을 덮어쓰지 않는다.
    try {
        const response = await fetch(modelUrl(model), { signal, credentials: "omit", referrerPolicy: "no-referrer" });
        if (response.status !== 200 || !response.body) throw Error("download");
        await consumeModel(model, response.body, signal, progress, writer);
        signal.throwIfAborted();
        await writer.close();
        return await handle.getFile();
    } catch (error) {
        await writer.abort().catch(() => undefined);
        throw error;
    }
}
