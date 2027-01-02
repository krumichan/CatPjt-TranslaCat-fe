import { useEffect, useRef, useState } from "react";

import type { Message, Text } from "./messages";
import { defaults, parsePreferences, type ModelId, type Preferences } from "./model";
import { forget, models, prepareModel, stored } from "./storage";
import type { LoadedModel } from "./useTranslationsQueue";

/** 선택값은 계정별로 저장하고 번역 모델 파일만 기기에서 공유한다. */
export function useLibrary(account: string, onLoad: (model: LoadedModel | null) => void, settings: boolean, textFor: Text) {
    // 공개 계정 ID가 없는 세션에서는 로그인 식별자를 저장소에 남기지 않는다.
    const key = account ? `tc:screen:1:${account}` : null;
    const [preferences, setPreferences] = useState<Preferences>(defaults);
    const [initialized, setInitialized] = useState(false);
    const [saved, setSaved] = useState<ModelId[]>([]);
    const [error, setError] = useState<Message | null>(null);
    const [progress, setProgress] = useState<number | null>(null);
    const [checking, setChecking] = useState(false);
    const [isolated, setIsolated] = useState<boolean | null>(null);
    const pending = useRef<AbortController | null>(null);
    const model = models.find(m => m.id === preferences.model) ?? models[0];

    // 서버 렌더링에서는 브라우저 저장소를 참조하지 않는다.
    useEffect(() => {
        let alive = true;
        void Promise.all(models.map(async m => (await stored(m)) ? m.id : null)).then(values => {
            if (!alive) return;
            try {
                if (key) setPreferences(parsePreferences(JSON.parse(localStorage.getItem(key) ?? "null")));
            } catch {
                setPreferences(defaults);
            }
            setIsolated(window.crossOriginIsolated);
            setSaved(values.filter((v): v is ModelId => v !== null));
            setInitialized(true);
        });
        return () => {
            alive = false;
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

    function cancel() {
        pending.current?.abort();
        pending.current = null;
        setProgress(null);
    }

    // 열기·저장·삭제를 직렬화하고 취소된 준비 결과는 모델 워커에 전달하지 않는다.
    async function run(action: "open" | "download" | "remove" | "local", file?: File) {
        if (pending.current || !initialized) return;
        if (action === "local" && !file) return;
        if (action !== "remove" && model.id === "quality" && !window.confirm(textFor("large"))) return;
        if (action === "remove" && !window.confirm(textFor("deleteConfirm"))) return;

        const task = new AbortController();
        pending.current = task;
        onLoad(null);
        setProgress(0);
        setChecking(action !== "download");
        setError(null);
        try {
            if (action === "remove") {
                await forget(model);
                setSaved(ids => ids.filter(id => id !== model.id));
                return;
            }

            // 사라진 저장 파일은 자동으로 다시 받지 않는다.
            const source = action === "open" ? await stored(model) : file;
            if (action === "open" && !source) {
                setSaved(ids => ids.filter(id => id !== model.id));
                throw Error("storage");
            }
            task.signal.throwIfAborted();
            const verified = await prepareModel(model, task.signal, p => {
                if (pending.current === task) setProgress(p);
            }, source ?? undefined);
            if (pending.current !== task) return;
            if (action === "download") setSaved(ids => [...new Set([...ids, model.id])]);
            if (!settings) onLoad({ file: verified, name: model.name, device: preferences.device });
        } catch (reason) {
            if (pending.current !== task) return;
            const code = reason instanceof Error ? reason.message : "";
            if (code === "invalid") setError("invalid");
            else if (code === "storage" || (reason instanceof DOMException && reason.name === "QuotaExceededError")) {
                setError("storage");
            } else setError("download");
        } finally {
            if (pending.current === task) {
                pending.current = null;
                setProgress(null);
            }
        }
    }

    return { preferences, initialized, isolated, saved, model, error, progress, checking, change, run, cancel };
}
