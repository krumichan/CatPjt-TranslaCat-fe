/** 배포 전에 검증한 원본의 해당 블록과 일치하는지 검사한다. */
export async function verifyBlock(bytes, expected) {
    const hash = await crypto.subtle.digest("SHA-256", bytes);
    if (btoa(String.fromCharCode(...new Uint8Array(hash))) !== expected) throw Error("invalid");
}

/** 중간부터 요청할 때 전체 응답이나 다른 구간을 이어 붙이지 않는다. */
export function checkResponse(response, start, total) {
    const headers = response.headers;
    if (!response.body || ![200, 206].includes(response.status)) throw Error("download");
    if (response.status === 206) {
        if (headers.get("Content-Range") !== `bytes ${start}-${total - 1}/${total}`) throw Error("range");
    } else if (start !== 0 || headers.has("Content-Range")) {
        throw Error("range");
    }

    // 파일 길이를 알 수 없으면 스트림의 마지막 블록에서 EOF까지 검사한다.
    const length = headers.get("Content-Length");
    const encoding = headers.get("Content-Encoding");
    if (length !== null && Number(length) !== total - start) throw Error("invalid");
    if (encoding && encoding !== "identity") throw Error("range");
}

// 디스크 쓰기 도중 탭이 닫혀도 다음 실행에서 마지막 정상 블록부터 복구한다.
async function prefix(handle, spec, buffer, signal, progress) {
    const { bytes, hashes, blockSize } = spec;
    const size = handle.getSize();
    let start = 0;
    while (start < bytes && start < size) {
        signal.throwIfAborted();
        const length = Math.min(blockSize, bytes - start);
        if (start + length > size) break;
        const part = buffer.subarray(0, length);
        if (handle.read(part, { at: start }) !== length) throw Error("storage");
        try {
            await verifyBlock(part, hashes[start / blockSize]);
        } catch (error) {
            if (error.message !== "invalid") throw error;
            break;
        }
        start += length;
        progress({ bytes: start, checking: true });
    }

    // 잘린 꼬리와 무결성이 깨진 구간 이후만 버린다.
    if (size !== start) {
        handle.truncate(start);
        handle.flush();
    }
    return start;
}

// 검증된 블록마다 디스크에 반영한다. 부분 쓰기가 발생하면 다음 실행의 재검증을 위해 종료한다.
function persist(handle, part, start) {
    if (handle.write(part, { at: start }) !== part.byteLength) throw Error("storage");
    handle.flush();
}

// 네트워크 청크와 파일 스트림을 원본과 같은 해시 경계에 맞춘다.
async function consume(input, spec, start, handle, buffer, signal, progress) {
    const { bytes, hashes, blockSize } = spec;
    const reader = input.getReader();
    const cancel = () => { void reader.cancel().catch(() => undefined); };
    signal.addEventListener("abort", cancel, { once: true });
    let used = 0;
    let lastReport = 0;

    try {
        // 최종 블록은 EOF 확인 뒤에만 저장해 초과 응답을 완료로 표시하지 않는다.
        while (start < bytes) {
            signal.throwIfAborted();
            const { done, value } = await reader.read();
            if (done || value.length + start + used > bytes) throw Error("invalid");
            let offset = 0;
            while (offset < value.length) {
                const length = Math.min(bytes - start, blockSize);
                const take = Math.min(length - used, value.length - offset);
                buffer.set(value.subarray(offset, offset + take), used);
                used += take;
                offset += take;
                if (used < length) {
                    if (performance.now() - lastReport > 250) {
                        progress({ bytes: start + used, checking: !handle });
                        lastReport = performance.now();
                    }
                    continue;
                }

                // 검증 중에는 버퍼를 덮어쓰지 않는다.
                const part = buffer.subarray(0, used);
                await verifyBlock(part, hashes[start / blockSize]);
                if (start + used === bytes && !(await reader.read()).done) throw Error("invalid");
                signal.throwIfAborted();
                if (handle) persist(handle, part, start);
                start += used;
                used = 0;
                progress({ bytes: start, checking: !handle });
            }
        }
    } finally {
        signal.removeEventListener("abort", cancel);
        await reader.cancel().catch(() => undefined);
        reader.releaseLock();
    }
}

/** 검증한 접두부 다음부터 한 번의 요청으로 받는다. 실패해도 이미 저장된 정상 블록은 유지한다. */
export async function resume(handle, spec, free, signal, progress, request = fetch) {
    const { bytes, blockSize, url } = spec;
    const buffer = new Uint8Array(Math.min(blockSize, bytes));
    const previous = handle.getSize();
    const start = await prefix(handle, spec, buffer, signal, progress);
    signal.throwIfAborted();
    if (start === bytes) return;
    if (free + previous - start < bytes - start) throw Error("storage");
    progress({ bytes: start, checking: false });

    // 자격 증명, 화면 정보, 현재 페이지 URL을 파일 제공자에게 전달하지 않는다.
    const response = await request(url, {
        signal, credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store",
        headers: start ? { Range: `bytes=${start}-` } : {},
    });
    try {
        checkResponse(response, start, bytes);
    } catch (error) {
        await response.body?.cancel().catch(() => undefined);
        throw error;
    }
    await consume(response.body, spec, start, handle, buffer, signal, progress);
}

// 로컬 파일은 복사하지 않는다. 다운로드는 전용 워커에서만 동기 파일 핸들을 연다.
async function prepare(spec, signal) {
    const { file, bytes, blockSize, hashes } = spec;
    const progress = state => self.postMessage(state);
    if (hashes.length !== Math.ceil(bytes / blockSize)) throw Error("invalid");
    if (file) {
        if (file.size !== bytes) throw Error("invalid");
        await consume(file.stream(), spec, 0, null, new Uint8Array(Math.min(blockSize, bytes)), signal, progress);
        return file;
    }

    // 이전에 받은 용량은 다시 요구하지 않는다. 할당량 추정이 없으면 실제 쓰기 오류를 처리한다.
    if (!navigator.storage?.getDirectory) throw Error("storage");
    const estimate = await navigator.storage.estimate?.().catch(() => null);
    const free = Math.max(0, (estimate?.quota ?? Infinity) - (estimate?.usage ?? 0));
    const root = await navigator.storage.getDirectory();
    const dir = await root.getDirectoryHandle(spec.directory, { create: true });
    const entry = await dir.getFileHandle(spec.name, { create: true });
    if (!entry.createSyncAccessHandle) throw Error("storage");
    const handle = await entry.createSyncAccessHandle();
    try {
        await resume(handle, spec, free, signal, progress);
    } finally {
        handle.close();
    }

    // 닫은 뒤에만 스냅샷을 만든다.
    signal.throwIfAborted();
    const saved = await entry.getFile();
    if (saved.size !== bytes) throw Error("storage");
    return saved;
}

// 워커 인스턴스당 한 작업만 맡기고 중지 후 파일 잠금 해제를 알린다.
if (typeof DedicatedWorkerGlobalScope !== "undefined" && self instanceof DedicatedWorkerGlobalScope) {
    const task = new AbortController();
    self.onmessage = async ({ data }) => {
        if (data.cancel) {
            task.abort();
            return;
        }
        try {
            const file = await prepare(data, task.signal);
            self.postMessage({ file });
        } catch (reason) {
            const storage = ["QuotaExceededError", "NotAllowedError", "NoModificationAllowedError", "SecurityError"];
            self.postMessage({ error: storage.includes(reason.name) ? "storage" : reason.message || "download" });
        }
    };
}
