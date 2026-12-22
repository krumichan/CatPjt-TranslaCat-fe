"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import type { CameraCopy } from "./messages";
import {
    CAMERA_LANGUAGE_PAIRS,
    initialCameraSelection,
    isCameraBatchValid,
    type CameraImageSource,
    type CameraLanguagePair,
    type CameraSegment,
} from "./model";
import type { CameraPhoto } from "./photo";
import {
    CameraRequestError,
    newCameraRequestId,
    recognizeCameraImage,
    saveWordbookEntry,
    translateCameraSegments,
} from "@/services/camera-translation/cameraTranslationService";

type SelectedPhoto = CameraPhoto & { url: string; sourceKind: CameraImageSource };
type Translation = { text: string | null; saved: boolean; key: string };
type Action = "photo" | "ocr" | "translation" | "save";

/** 한 브라우저 세션에서 선택 사진과 번역 결과의 소유권을 함께 유지한다. */
export function useCameraTranslation(sessionId: string, copy: CameraCopy) {
    const active = useRef<AbortController | null>(null);
    const url = useRef<string | null>(null);
    const [photo, setPhoto] = useState<SelectedPhoto | null>(null);
    const [pair, setPair] = useState<CameraLanguagePair>(CAMERA_LANGUAGE_PAIRS[0]);
    const [segments, setSegments] = useState<CameraSegment[] | null>(null);
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [translations, setTranslations] = useState(new Map<string, Translation>());
    const [busy, setBusy] = useState<Action | null>(null);
    const t = useTranslations("Navigation");
    const [message, setMessage] = useState<string | null>(null);
    const selected = segments?.filter(({ id }) => selectedIds.includes(id)) ?? [];

    useEffect(() => () => {
        active.current?.abort();
        if (url.current) URL.revokeObjectURL(url.current);
    }, []);

    /** 같은 화면에서 사용자 요청을 하나씩 진행하고 세션 종료 시 결과를 폐기한다. */
    async function run(action: Action, task: (signal: AbortSignal) => Promise<void>, error: string) {
        if (active.current) return;
        const controller = new AbortController();
        active.current = controller;
        setMessage(null);
        setBusy(action);

        try {
            await task(controller.signal);
        } catch (failure) {
            // 서버 교체로 인식 작업을 잃어도 원본을 유지하고 명시적 재시도만 받는다.
            if (!controller.signal.aborted) {
                const missing = action === "ocr" && failure instanceof CameraRequestError && failure.status === 404;
                setMessage(missing ? t("lost") : error);
            }
        } finally {
            active.current = null;
            if (!controller.signal.aborted) setBusy(null);
        }
    }

    /** 이미지 또는 언어 방향이 바뀌면 이전 이미지의 인식·번역 결과를 비운다. */
    function clearResult() {
        setSegments(null);
        setSelectedIds([]);
        setTranslations(new Map());
        setMessage(null);
    }

    /** 새 사진이 정상적으로 준비된 경우에만 이전 미리보기를 교체한다. */
    function selectPhoto(
        prepare: () => Promise<CameraPhoto>,
        sourceKind: CameraImageSource,
        error: string,
    ) {
        return run("photo", async (signal) => {
            const image = await prepare();
            signal.throwIfAborted();
            const nextUrl = URL.createObjectURL(image.blob);
            if (url.current) URL.revokeObjectURL(url.current);
            url.current = nextUrl;
            clearResult();
            setPhoto({ ...image, url: nextUrl, sourceKind });
        }, error);
    }

    /** 선택한 언어 방향으로만 인식 및 번역 요청을 새로 시작한다. */
    function choosePair(next: CameraLanguagePair) {
        if (active.current || next === pair) return;
        setPair(next);
        clearResult();
    }

    /** 현재 사진의 인식 결과와 서버가 받을 수 있는 초기 선택을 준비한다. */
    function recognize() {
        if (!photo) return;
        return run("ocr", async (signal) => {
            const result = await recognizeCameraImage(photo.blob, pair, { sessionId, signal });
            signal.throwIfAborted();
            setSegments(result);
            setSelectedIds(initialCameraSelection(result));
            setTranslations(new Map());
        }, copy.requestError);
    }

    /** 사용자 선택을 변경하되 이전에 완료된 번역과 저장 상태는 유지한다. */
    function setSelected(id: string, checked: boolean) {
        setSelectedIds((ids) => checked ? [...ids, id] : ids.filter((value) => value !== id));
    }

    /** 선택한 표현만 번역하고 동일 번역에 대한 저장 재시도 키를 재사용한다. */
    function translate() {
        if (!isCameraBatchValid(selected)) return;
        return run("translation", async (signal) => {
            const result = await translateCameraSegments(selected, pair, { sessionId, signal });
            signal.throwIfAborted();
            const updates = result.map(({ id, translatedText }) => ({
                id, text: translatedText, saved: false, key: newCameraRequestId(),
            }));
            setTranslations((previous) => {
                const next = new Map(previous);
                for (const { id, ...value } of updates) {
                    if (previous.get(id)?.text === value.text) continue;
                    next.set(id, value);
                }
                return next;
            });
        }, copy.requestError);
    }

    /** 사용자에게 표시된 원문·번역 쌍을 단어장에 보낸다. */
    function save(segment: CameraSegment) {
        const result = translations.get(segment.id);
        if (!photo || !result?.text || result.saved) return;
        const text = result.text;
        return run("save", async (signal) => {
            await saveWordbookEntry({
                ...pair,
                sourceText: segment.text,
                targetText: text,
                context: null,
                sourceLabel: null,
            }, photo.sourceKind, result.key, { sessionId, signal });
            signal.throwIfAborted();
            setTranslations((previous) => new Map(previous).set(segment.id, { ...result, saved: true }));
        }, copy.requestError);
    }

    return {
        photo, pair, segments, selectedIds, translations, busy, message,
        canTranslate: isCameraBatchValid(selected),
        selectPhoto, choosePair, recognize, setSelected, translate, save,
    };
}
