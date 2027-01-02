"use client";

import { Surface } from "@/components/common/Surface";
import { Choice } from "@/components/common/Choice";
import { ServiceHeading } from "@/components/service-select/ServiceHeading";

import { BookOpen, Camera, Check, ClipboardList, ImagePlus, Languages, Pencil } from "lucide-react";
import { CameraPreview } from "./CameraPreview";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { getCameraCopy } from "@/features/camera-translation/messages";
import { CAMERA_LANGUAGE_PAIRS, WORDBOOK_PATH } from "@/features/camera-translation/model";
import { captureCameraPhoto, planFocus, prepareCameraFile } from "@/features/camera-translation/photo";
import { useCameraTranslation } from "@/features/camera-translation/useCameraTranslation";
import { useStillCamera } from "@/features/camera-translation/useStillCamera";
import { Link } from "@/navigation";

const panel = "tc-panel rounded-[18px] border border-[var(--tc-ocean-border)] bg-[var(--tc-panel)] p-4 sm:p-6";
const button = "tc-btn";
const action = "tc-btn tc-fill";

/** 로그인 계정이 바뀌면 미리보기와 편집 상태도 함께 폐기한다. */
export function SessionWorkspace({ sessionId }: { sessionId: string }) {
    const locale = useLocale();
    const copy = getCameraCopy(locale);
    const languages = new Intl.DisplayNames([locale === "learning" ? "ja" : locale], { type: "language" });
    const flow = useCameraTranslation(sessionId, copy);
    const { videoRef, status: cameraStatus, ready, setReady, closeCamera, openCamera } = useStillCamera();
    const [cameraError, setCameraError] = useState(false);
    const title = useTranslations("Navigation");
    const nav = useTranslations("Navigation.panel");
    const [editing, setEditing] = useState<{ id: string; source: string; translation: string } | null>(null);

    // 취소할 때 원래 번역과 저장 상태를 보존하기 위해 명시적으로 적용할 때만 페이지를 갱신한다.
    function openEditor(id?: string) {
        const line = flow.segments?.find((item) => item.id === id);
        if (!line) return;
        setEditing({
            id: line.id,
            source: line.text,
            translation: flow.photo.translations.get(line.id)?.text ?? "",
        });
    }

    const [inputError, setInputError] = useState("");
    const busy = flow.busy !== null;
    const progress = {
        photo: copy.loading, ocr: copy.reading, translation: copy.translating, save: copy.saving,
    };

    /** 카메라 권한 오류를 사용자에게 표시하고 파일 선택은 계속 제공한다. */
    async function startCamera() {
        setCameraError(false);
        try {
            await openCamera();
        } catch {
            setCameraError(true);
        }
    }

    /** 캡처한 프레임으로 사진을 바꾸고 카메라 사용을 종료한다. */
    async function takePhoto() {
        const video = videoRef.current;
        if (!video) return;
        setInputError("");
        await flow.selectPhoto(async () => [await captureCameraPhoto(video)], "CAMERA_CAPTURE", copy.captureError);
        closeCamera();
    }

    /** 동일한 경로로 파일을 검사하고 클립보드 본문이나 HTML 링크는 전송하지 않는다. */
    function importFiles(files: File[], pasted = false) {
        if (busy || !files.length) return;
        if (files.length > 20 || files.reduce((total, file) => total + file.size, 0) > 64 * 1024 * 1024) {
            setInputError(copy.fileLimit);
            return;
        }
        setInputError("");
        setCameraError(false);
        closeCamera();
        void flow.selectPhoto(async () => {
            // 한 번에 한 장씩 디코딩해 여러 파일이 동시에 메모리에 펼쳐지지 않게 한다.
            const photos = [];
            for (const file of files) photos.push(await prepareCameraFile(file));
            return photos;
        }, pasted ? "SCREENSHOT_SHARE" : "SCREENSHOT_PICKER", copy.imageError);
    }

    /** 직접 누른 경우에만 브라우저 읽기 권한을 요청한다. */
    async function pasteImage() {
        try {
            const items = await navigator.clipboard.read();
            for (const item of items) {
                const type = item.types.find(mime => ["image/png", "image/jpeg", "image/webp"].includes(mime));
                if (!type) continue;
                const blob = await item.getType(type);
                importFiles([new File([blob], "clipboard", { type })], true);
                return;
            }
            setInputError(copy.clipboardError);
        } catch {
            setInputError(copy.clipboardError);
        }
    }

    useEffect(() => {
        // 편집기 안의 일반 텍스트 붙여넣기는 브라우저에 맡긴다.
        function paste(event: ClipboardEvent) {
            if (event.target instanceof HTMLElement && event.target.closest("input, textarea, [contenteditable]")) return;
            const images = Array.from(event.clipboardData?.files ?? []).filter(file => file.type.startsWith("image/"));
            if (images.length) {
                event.preventDefault();
                importFiles(images, true);
            }
        }
        document.addEventListener("paste", paste);
        return () => document.removeEventListener("paste", paste);
    });

    return (
        <main className="tc-workspace space-y-4">
            <ServiceHeading art="tm-photo" title={title("cameraTranslation")} description={nav("photoHint")} />
            <div className="b-file-heading">
                <h2>{nav("photoText")}</h2>
                <Link href={WORDBOOK_PATH} className="tc-btn b-small">
                    <BookOpen className="size-4" aria-hidden="true" /> {copy.wordbookTitle}
                </Link>
            </div>

            <div className="tc-split tc-photo"
                onDragOver={event => event.preventDefault()}
                onDrop={event => {
                    event.preventDefault();
                    importFiles(Array.from(event.dataTransfer.files));
                }}>
                <section className={`${panel} space-y-4`} aria-label={copy.preview}>
                    <div className="b-camera-tools flex flex-wrap items-center gap-2">
                        <label title={copy.chooseFile} className={`tc-btn b-small gap-2 cursor-pointer focus-within:outline-2 ${busy ? "opacity-50" : ""}`}>
                            <ImagePlus className="size-4" aria-hidden="true" /> {nav("choosePhoto")}
                            <input
                                className="sr-only"
                                type="file" multiple aria-label={copy.chooseFile}
                                accept="image/jpeg,image/png,image/webp"
                                disabled={busy}
                                onChange={(event) => {
                                    const files = Array.from(event.currentTarget.files ?? []);
                                    event.currentTarget.value = "";
                                    importFiles(files);
                                }}
                            />
                        </label>
                        <button type="button" className="tc-btn b-small" disabled={busy} onClick={() => void pasteImage()}>
                            <ClipboardList size={16} aria-hidden /> {copy.paste}
                        </button>
                        {cameraStatus === "closed" ? (
                            <button type="button" className="tc-btn b-small" disabled={busy} onClick={() => void startCamera()}>
                                <Camera className="size-4" aria-hidden="true" /> {copy.openCamera}
                            </button>
                        ) : (
                            <>
                                <button type="button" className={button} onClick={closeCamera}>
                                    {copy.closeCamera}
                                </button>
                                <button type="button" className={button} disabled={busy || !ready}
                                    onClick={() => void takePhoto()}>
                                    {copy.capture}
                                </button>
                            </>
                        )}
                    </div>
                    {!flow.photo && cameraStatus === "closed" && (
                        <div className="tc-drop rounded-2xl border-2 border-dashed border-[var(--tc-ocean-border)] bg-[var(--tc-soft)] px-4 py-10 text-center">
                            <ImagePlus className="mx-auto mb-2 size-10 text-[var(--tc-mint)]" aria-hidden="true" />
                            <p className="text-sm font-semibold">{copy.hint}</p>
                            <span className="text-xs">JPEG · PNG · WebP · {copy.fileLimit}</span>
                        </div>
                    )}
                    <video
                        ref={videoRef}
                        autoPlay
                        muted
                        playsInline
                        onLoadedData={(event) => setReady(event.currentTarget.videoWidth > 0)}
                        aria-label={copy.preview}
                        className={cameraStatus === "open" ? "max-h-80 w-full rounded-xl bg-black object-contain" : "hidden"}
                    />
                    {cameraStatus !== "open" && flow.photo && (
                        <CameraPreview key={flow.photo.url} photo={flow.photo} copy={copy}
                            targetLanguage={flow.pair.targetLanguage} />
                    )}
                    {flow.count > 1 && (
                        <nav aria-label={copy.page} className="flex flex-wrap gap-2">
                            {Array.from({ length: flow.count }, (_, i) => (
                                <button key={i} className={i === flow.index ? action : button} type="button"
                                    disabled={busy} aria-current={i === flow.index ? "page" : undefined}
                                    onClick={() => flow.setIndex(i)}>{i + 1}</button>
                            ))}
                        </nav>
                    )}
                    {inputError && <p role="alert">{inputError}</p>}
                    {cameraError && <p role="alert" className="text-sm text-red-600 dark:text-red-300">{copy.captureError}</p>}
                </section>

                <div className="grid gap-4">
                    <section className={panel}>
                        <div className="flex flex-wrap items-end gap-3">
                            <label className="flex grow flex-col gap-1 text-sm font-medium">
                                {copy.language}
                                <Choice
                                    className="min-h-11 rounded-xl border border-slate-300 bg-transparent px-2 dark:border-slate-600"
                                    value={flow.pair.sourceLanguage}
                                    disabled={busy}
                                    onChange={(event) => {
                                        const pair = CAMERA_LANGUAGE_PAIRS.find(
                                            ({ sourceLanguage }) => sourceLanguage === event.currentTarget.value,
                                        );
                                        if (pair) flow.choosePair(pair);
                                    }}
                                >
                                    {CAMERA_LANGUAGE_PAIRS.map(({ sourceLanguage, targetLanguage }) => (
                                        <option key={sourceLanguage} value={sourceLanguage}>
                                            {languages.of(sourceLanguage)} → {languages.of(targetLanguage)}
                                        </option>
                                    ))}
                                </Choice>
                            </label>
                            <button type="button" className={button} disabled={!flow.photo || busy}
                                onClick={() => { closeCamera(); void flow.recognize(); }}>
                                {copy.readText}
                            </button>
                            <button type="button" className={action} disabled={!flow.photo || busy}
                                onClick={() => { closeCamera(); void flow.recognize(true); }}>
                                {copy.translateImage}
                            </button>
                            {busy && flow.busy !== "save" && (
                                <button className={button} type="button" onClick={flow.cancel}>{copy.stop}</button>
                            )}
                        </div>
                        {flow.busy && <p role="status" className="text-sm">{progress[flow.busy]}</p>}
                        {flow.message && <p role="alert" className="text-sm text-red-600 dark:text-red-300">{flow.message}</p>}
                    </section>

                    <section hidden={!flow.segments} className={`${panel} space-y-4`} aria-label={copy.recognized}>
                        <h2 className="text-lg font-bold">{copy.recognized}</h2>
                        {flow.segments?.length === 0 && <p role="status">{copy.noText}</p>}
                        {!!flow.segments?.length && (
                            <>
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <p className="text-sm text-slate-600 dark:text-slate-300">{copy.selection}</p>
                                    <button type="button" className={button} onClick={() => openEditor(flow.segments?.[0]?.id)} disabled={busy}>
                                        {copy.edit}
                                    </button>
                                    <button type="button" className={action} disabled={!flow.canTranslate || busy}
                                        onClick={() => void flow.translate()}>
                                        <Languages size={19} aria-hidden /> {copy.translate}
                                    </button>
                                </div>
                                <ul className="max-h-[32rem] space-y-3 overflow-y-auto">
                                    {flow.segments.map((segment) => {
                                        const result = flow.photo.translations.get(segment.id);
                                        const suggestion = flow.photo.suggestion;
                                        const canFocus = planFocus(flow.photo, segment.polygon) !== null;
                                        return (
                                            <li key={segment.id} className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                                                <label className="flex items-start gap-2 text-sm">
                                                    <input type="checkbox" className="mt-1 size-4"
                                                        checked={flow.photo.selected.includes(segment.id)}
                                                        disabled={busy}
                                                        onChange={(event) => flow.setSelected(segment.id, event.currentTarget.checked)} />
                                                    <span className="break-words">{segment.text}</span>
                                                </label>
                                                <button className="tc-mini" type="button" aria-label={`${copy.edit} · ${segment.text}`} disabled={busy}
                                                    onClick={() => openEditor(segment.id)}>
                                                    <Pencil size={16} aria-hidden />
                                                </button>
                                                {editing?.id === segment.id && (
                                                    <Surface className="b-photo-editor" title={copy.edit} onDismiss={() => setEditing(null)}>
                                                        <div className="grid gap-4">
                                                            {canFocus && (
                                                                <div className="flex flex-wrap items-center gap-2">
                                                                    <button type="button" className={button}
                                                                        disabled={busy || suggestion?.id === segment.id}
                                                                        onClick={() => void flow.reread(segment)}>
                                                                        {copy.focus}
                                                                    </button>
                                                                    {suggestion?.id === segment.id && (
                                                                        <>
                                                                            <span className="break-all">{suggestion.text}</span>
                                                                            <button type="button" className={button} disabled={busy}
                                                                                onClick={() => setEditing({ ...editing, source: suggestion.text, translation: "" })}>
                                                                                {copy.apply}
                                                                            </button>
                                                                        </>
                                                                    )}
                                                                </div>
                                                            )}
                                                            <label>{copy.original}
                                                                <textarea aria-label={copy.original} disabled={busy} value={editing.source}
                                                                    onChange={(event) => setEditing({
                                                                        ...editing, source: event.target.value, translation: "",
                                                                    })} />
                                                            </label>
                                                            <label>{copy.translated}
                                                                <textarea aria-label={copy.translated} disabled={busy} value={editing.translation}
                                                                    onChange={(event) => setEditing({ ...editing, translation: event.target.value })} />
                                                            </label>
                                                        </div>
                                                        <footer className="tc-dialog-actions mt-4">
                                                            <button type="button" className="tc-btn" onClick={() => setEditing(null)}>
                                                                {nav("abort")}
                                                            </button>
                                                            <button type="button" className="tc-btn tc-fill" disabled={busy} onClick={() => {
                                                                // 원문이 바뀌면 이전 번역을 폐기한 뒤 새 번역만 연결한다.
                                                                const changed = editing.source !== segment.text;
                                                                if (changed) flow.edit(segment.id, true, editing.source);
                                                                if (editing.translation !== (changed ? "" : result?.text ?? "")) {
                                                                    flow.edit(segment.id, false, editing.translation);
                                                                }
                                                                setEditing(null);
                                                            }}>
                                                                <Check size={19} aria-hidden /> {copy.apply}
                                                            </button>
                                                        </footer>
                                                    </Surface>
                                                )}
                                                {result && (
                                                    <div className="space-y-2 pl-6 text-sm" aria-label={copy.translated}>
                                                        <p className="break-words">{result.text || copy.translationFailed}</p>
                                                        {result.text && ([...segment.text].length > 200 || [...result.text].length > 500)
                                                            ? <p>{copy.wordLimit}</p> : result.text?.trim() && segment.text.trim() && (
                                                            <button type="button" className={button} disabled={busy || result.saved}
                                                                onClick={() => void flow.save(segment)}>
                                                                {result.saved ? copy.saved : copy.save}
                                                            </button>
                                                        )}
                                                    </div>
                                                )}
                                            </li>
                                        );
                                    })}
                                </ul>
                            </>
                        )}
                    </section>
                </div>
            </div>
        </main>
    );
}
