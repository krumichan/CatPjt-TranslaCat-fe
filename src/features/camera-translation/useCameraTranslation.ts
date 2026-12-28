"use client";

import { useTranslations } from "next-intl";
import { measureImageStep } from "@/features/image-composition/imageTiming";
import { useEffect, useRef, useState } from "react";

import type { CameraCopy } from "./messages";
import { CAMERA_LANGUAGE_PAIRS, type CameraImageSource, type CameraLanguagePair, type CameraSegment } from "./model";
import { focusPhoto, type CameraPhoto } from "./photo";
import { readPhoto, translateLines } from "./pipeline";
import { CameraRequestError, newCameraRequestId, recognizeCameraImage, saveWordbookEntry } from "@/services/camera-translation/cameraTranslationService";

type Translation = { text: string | null; saved: boolean; edited?: boolean; key: string };
type Page = CameraPhoto & {
    url: string;
    sourceKind: CameraImageSource;
    lines: CameraSegment[] | null;
    selected: string[];
    suggestion?: { id: string; text: string };
    translations: Map<string, Translation>;
};
type Action = "photo" | "ocr" | "translation" | "save";

/** 원본을 유지하고 입력 세트 안에서만 문맥·선택·저장 키를 공유한다. 세션 이탈 시 모든 요청을 중단한다. */
export function useCameraTranslation(sessionId: string, copy: CameraCopy) {
    const active = useRef<AbortController | null>(null);
    const urls = useRef<string[]>([]);
    const [pages, setPages] = useState<Page[]>([]);
    const [index, setIndex] = useState(0);
    const [pair, setPair] = useState<CameraLanguagePair>(CAMERA_LANGUAGE_PAIRS[0]);
    const [busy, setBusy] = useState<Action | null>(null);
    const [message, setMessage] = useState<string | null>(null);
    const t = useTranslations("Navigation");
    const photo = pages[index];
    const segments = photo?.lines;
    const selected = segments?.filter(line => photo.selected.includes(line.id) && line.text.trim()) ?? [];

    useEffect(() => () => {
        active.current?.abort();
        urls.current.forEach(url => URL.revokeObjectURL(url));
    }, [sessionId]);

    /** 실행권을 얻은 요청만 상태를 바꾼다. 취소된 작업의 늦은 응답은 폐기한다. */
    async function run(action: Action, task: (signal: AbortSignal) => Promise<void>, error: string) {
        if (active.current) return;
        const controller = new AbortController();
        active.current = controller;
        setMessage(null);
        setBusy(action);
        try {
            await task(controller.signal);
        } catch (failure) {
            if (!controller.signal.aborted) {
                const lost = action === "ocr" && failure instanceof CameraRequestError && failure.status === 404;
                setMessage(lost ? t("lost") : error);
            }
        } finally {
            if (active.current === controller) {
                active.current = null;
                setBusy(null);
            }
        }
    }

    /** 선택한 파일을 순서대로 점검한 후 일괄 교체한다. 중간 실패 시 기존 결과를 유지한다. */
    function selectPhoto(load: () => Promise<CameraPhoto[]>, sourceKind: CameraImageSource, error: string) {
        return run("photo", async signal => {
            const images = await load();
            signal.throwIfAborted();
            if (!images.length) throw new Error("EMPTY");

            const next = images.map(image => ({
                ...image, url: URL.createObjectURL(image.blob), sourceKind,
                lines: null, selected: [], translations: new Map<string, Translation>(),
            }));
            urls.current.forEach(url => URL.revokeObjectURL(url));
            urls.current = next.map(page => page.url);
            setPages(next);
            setIndex(0);
        }, error);
    }

    /** 비동기 응답을 요청을 시작한 원본에만 귀속한다. */
    function update(page: Page, edit: (value: Page) => Page) {
        setPages(current => current.map(value => value.url === page.url ? edit(value) : value));
    }

    /** 언어 방향이 달라지면 원본만 유지하고 기존 인식·저장 상태를 비운다. */
    function choosePair(next: CameraLanguagePair) {
        if (active.current || next === pair) return;
        setPair(next);
        setPages(current => current.map(page => ({ ...page, suggestion: undefined, lines: null, selected: [], translations: new Map() })));
        setMessage(null);
    }

    /** 완성된 줄만 바꾸고 재시도 실패 시 기존 번역·저장 상태를 보존한다. */
    async function translatePage(page: Page, lines: CameraSegment[], previous: string, signal: AbortSignal) {
        setBusy("translation");
        const results = await measureImageStep("translate", () =>
            translateLines(lines, previous, pair, { sessionId, signal }));
        signal.throwIfAborted();
        const revised = results.map(({ id, text }) => ({ id, text, saved: false, key: newCameraRequestId() }));
        update(page, current => {
            const translations = new Map(current.translations);
            for (const { id, ...result } of revised) {
                const old = translations.get(id);
                if (!old || (result.text && result.text !== old.text)) translations.set(id, result);
            }
            return { ...current, translations };
        });
        if (results.some(result => !result.text)) setMessage(copy.translationFailed);
    }

    /** 기본 동작은 전 페이지를 순서대로 번역한다. 원문 확인 모드에서는 선택한 한 장만 인식한다. */
    function recognize(all = false) {
        if (!photo) return;
        return run("ocr", async signal => {
            let previous = "";
            const targets = all ? pages : [photo];
            for (const [position, page] of targets.entries()) {
                signal.throwIfAborted();
                if (all) setIndex(position);
                setBusy("ocr");

                // 재시도는 이미 인식한 원문과 사용자가 고친 번역을 보존해 미완료 항목만 처리한다.
                const lines = page.lines ?? await measureImageStep("ocr", () =>
                    readPhoto(page, pair, { sessionId, signal }));
                signal.throwIfAborted();
                if (!page.lines) update(page, value => ({ ...value, lines, selected: lines.map(item => item.id) }));
                if (!all) continue;
                const pending = lines.filter(line => line.text.trim() && !page.translations.get(line.id)?.text);
                if (pending.length) await translatePage(page, pending, previous, signal);
                previous = lines[lines.length - 1]?.text ?? "";
            }
            if (all) setIndex(0);
        }, copy.requestError);
    }

    /** 사용자가 요청한 곳만 다시 읽는다. 다른 문장이나 기존 번역은 확인 전까지 변경하지 않는다. */
    function reread(line: CameraSegment) {
        const points = line.polygon;
        if (!points?.length || !photo || photo.suggestion?.id === line.id) return;
        return run("ocr", async signal => {
            update(photo, value => ({ ...value, suggestion: undefined }));
            const image = await focusPhoto(photo, points);
            signal.throwIfAborted();
            const candidates = await measureImageStep("reread", () =>
                recognizeCameraImage(image, pair, { sessionId, signal }));
            signal.throwIfAborted();

            // 서로 다른 말풍선이 한꺼번에 검출되면 원문 대체 후보로 쓰지 않는다.
            const text = candidates.length === 1 ? candidates[0].text : "";
            if (!text || text === line.text) {
                setMessage(copy.noAlternative);
                return;
            }
            update(photo, value => ({ ...value, suggestion: { id: line.id, text } }));
        }, copy.requestError);
    }

    /** 원문 변경 시 낡은 번역을 버리고, 번역문 수정 시 새 저장 키를 발급한다. */
    function edit(id: string, source: boolean, text: string) {
        if (active.current) return;
        const key = newCameraRequestId();
        update(photo, current => {
            const translations = new Map(current.translations);
            if (source) translations.delete(id);
            else translations.set(id, { text, key, saved: false, edited: true });
            const lines = source ? current.lines?.map(line => line.id === id ? { ...line, text } : line) : current.lines;
            return { ...current, suggestion: undefined, translations, lines: lines ?? null };
        });
    }

    /** 본인이 선택한 표현을 최신 버전과 동일한 요청 키로 한 번만 저장한다. */
    function save(segment: CameraSegment) {
        const result = photo?.translations.get(segment.id);
        if (!result?.text || result.saved) return;
        const text = result.text;
        return run("save", async signal => {
            await saveWordbookEntry({
                ...pair, sourceText: segment.text, targetText: text, context: null, sourceLabel: null,
            }, photo.sourceKind, result.key, { sessionId, signal });
            signal.throwIfAborted();
            update(photo, current => ({
                ...current, translations: new Map(current.translations).set(segment.id, { ...result, saved: true }),
            }));
        }, copy.requestError);
    }

    return {
        photo, pair, segments, busy, message, index, count: pages.length, setIndex, edit, reread,
        canTranslate: selected.length > 0, selectPhoto, choosePair, recognize, save,
        cancel: () => active.current?.abort(),
        translate: () => run("translation", signal => translatePage(photo, selected, "", signal), copy.requestError),
        setSelected: (id: string, checked: boolean) => update(photo, current => ({
            ...current, selected: checked ? [...current.selected, id] : current.selected.filter(value => value !== id),
        })),
    };
}
