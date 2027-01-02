import { useEffect, useRef, useState } from "react";

import type { Message, Text } from "./messages";
import { defaults, parsePreferences, type Preferences } from "./model";
import { exclusive, forget, inventory, models, prepareModel, stored, type Transfer } from "./storage";
import type { LoadedModel } from "./useTranslationsQueue";

/** 선택값은 계정별로 저장하고 번역 모델 파일만 기기에서 공유한다. */
export function useLibrary(account: string, onLoad: (model: LoadedModel | null) => void, settings: boolean, textFor: Text) {
    // 공개 계정 ID가 없는 세션에서는 로그인 식별자를 저장소에 남기지 않는다.
    const key = account ? `tc:screen:1:${account}` : null;
    const [preferences, setPreferences] = useState<Preferences>(defaults);
    const [initialized, setInitialized] = useState(false);
    const [disk, setDisk] = useState<Awaited<ReturnType<typeof inventory>>>({ items: {}, saved: [], free: undefined });
    const [error, setError] = useState<Message | null>(null);
    const [transfer, setTransfer] = useState<Transfer | null>(null);
    const [operation, setOperation] = useState<"download" | "verify" | "remove">("verify");
    const [isolated, setIsolated] = useState<boolean | null>(null);
    const revision = useRef(0);
    const pending = useRef<AbortController | null>(null);
    const model = models.find(m => m.id === preferences.model) ?? models[0];

    // 서버 렌더링에서는 브라우저 저장소를 참조하지 않는다.
    useEffect(() => {
        let alive = true;
        void inventory().then(snapshot => {
            if (!alive) return;
            try {
                if (key) setPreferences(parsePreferences(JSON.parse(localStorage.getItem(key) ?? "null")));
            } catch {
                setPreferences(defaults);
            }
            setIsolated(window.crossOriginIsolated);
            setDisk(snapshot);
            setTransfer(null);
            setInitialized(true);
        });

        // 다른 탭의 저장·삭제와 브라우저의 자동 회수를 다시 반영한다.
        async function refresh() {
            if (pending.current) return;
            const request = ++revision.current;
            const snapshot = await inventory();
            if (alive && request === revision.current && !pending.current) setDisk(snapshot);
        }
        window.addEventListener("focus", refresh);
        return () => {
            alive = false;
            window.removeEventListener("focus", refresh);
            pending.current?.abort();
            pending.current = null;
        };
    }, [key]);

    // 표시 설정만 바꿀 때는 실행 중인 모델을 해제하지 않는다.
    function change(patch: Partial<Preferences>) {
        if (patch.model || patch.device) {
            cancel();
            onLoad(null);
            setError(null);
        }
        const next = parsePreferences({ ...preferences, ...patch });
        setPreferences(next);
        try {
            if (key) localStorage.setItem(key, JSON.stringify(next));
        } catch {
            // 저장을 제한한 브라우저에서는 현재 탭에만 적용한다.
        }
    }

    // 종료 응답이 오기 전까지는 다음 작업을 시작하지 않는다.
    function cancel() {
        pending.current?.abort();
    }

    // 내려받기와 삭제는 탭 간에도 직렬화한다. 로컬 파일은 브라우저 저장소와 별도로 연다.
    async function run(action: "open" | "download" | "remove" | "previous" | "local", file?: File) {
        if (pending.current || !initialized || (action === "local" && !file)) return;
        const deleting = action === "remove" || action === "previous";
        if (deleting) {
            if (!window.confirm(textFor(action === "previous" ? "oldConfirm" : "deleteConfirm"))) return;
        } else if (model.id === "quality" && !window.confirm(textFor("large"))) return;

        // 워커가 종료되기 전에 취소되면 실행 중이던 모델을 다시 연결하지 않는다.
        const task = new AbortController();
        revision.current++;
        pending.current = task;
        if (action !== "previous") onLoad(null);
        setTransfer({ bytes: 0, checking: action !== "download" });
        setOperation(deleting ? "remove" : action === "download" ? "download" : "verify");
        setError(null);

        // 사라진 파일을 자동으로 다시 받지 않는다.
        async function perform() {
            task.signal.throwIfAborted();
            if (deleting) {
                await forget(model, action === "previous");
                return;
            }
            const source = action === "open" ? await stored(model) : file;
            if (action === "open" && !source) throw Error("storage");
            const verified = await prepareModel(model, task.signal, state => {
                if (pending.current === task && !task.signal.aborted) setTransfer(state);
            }, source ?? undefined);
            if (pending.current === task && !task.signal.aborted && !settings) {
                onLoad({ file: verified, name: model.name, device: preferences.device });
            }
        }

        try {
            if (action === "local") await perform();
            else await exclusive(model, perform);
        } catch (reason) {
            if (pending.current !== task || task.signal.aborted) return;
            const code = reason instanceof Error ? reason.message : "";
            if (code === "invalid" || code === "storage" || code === "range" || code === "inUse") setError(code);
            else setError(deleting ? "storage" : "download");
        } finally {
            // 취소·통신 오류 시에도 디스크에 반영된 지점부터 이어받을 수 있게 한다.
            const snapshot = await inventory();
            if (pending.current === task) {
                pending.current = null;
                setDisk(snapshot);
                setTransfer(null);
            }
        }
    }

    const progress = transfer ? Math.floor(transfer.bytes * 100 / model.bytes) : null;
    return {
        preferences, initialized, isolated, ...disk, model, error, progress, transfer,
        downloading: operation === "download", removing: operation === "remove", change, run, cancel,
    };
}
