"use client";

import { ServiceHeading } from "@/components/service-select/ServiceHeading";

import { BookOpen, Camera, ImagePlus } from "lucide-react";
import Image from "next/image";
import { useLocale } from "next-intl";
import { useState } from "react";

import { getCameraCopy } from "@/features/camera-translation/messages";
import { CAMERA_LANGUAGE_PAIRS, isCameraBatchValid, WORDBOOK_PATH } from "@/features/camera-translation/model";
import { captureCameraPhoto, prepareCameraFile } from "@/features/camera-translation/photo";
import { useCameraTranslation } from "@/features/camera-translation/useCameraTranslation";
import { useStillCamera } from "@/features/camera-translation/useStillCamera";
import { Link } from "@/navigation";

const panel = "rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900";
const button = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-50 dark:border-slate-600";
const action = "inline-flex min-h-11 items-center justify-center rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50";

/** 사진 촬영·파일 입력과 OCR·번역·단어장 저장을 한 화면에 연결한다. */
export function CameraTranslationWorkspace({ sessionId }: { sessionId: string }) {
    const locale = useLocale();
    const copy = getCameraCopy(locale);
    const languages = new Intl.DisplayNames([locale === "learning" ? "ja" : locale], { type: "language" });
    const flow = useCameraTranslation(sessionId, copy);
    const { videoRef, status: cameraStatus, ready, setReady, closeCamera, openCamera } = useStillCamera();
    const [cameraError, setCameraError] = useState(false);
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
        await flow.selectPhoto(() => captureCameraPhoto(video), "CAMERA_CAPTURE", copy.captureError);
        closeCamera();
    }

    return (
        <main className="mx-auto w-full max-w-6xl space-y-6 px-5 pb-12 pt-20 sm:px-8">
            <ServiceHeading art="tm-photo" title={copy.cameraTitle} description={copy.cameraDescription}>
                <Link href={WORDBOOK_PATH} className={button}>
                    <BookOpen className="size-4" aria-hidden="true" /> {copy.wordbookTitle}
                </Link>
            </ServiceHeading>

            <div className={flow.segments ? "grid items-start gap-5 md:grid-cols-2" : "mx-auto max-w-2xl"}>
                <section className={`${panel} space-y-4`} aria-label={copy.preview}>
                    <div className="flex flex-wrap gap-2">
                        <label className={`${action} gap-2 cursor-pointer focus-within:outline-2 ${busy ? "opacity-50" : ""}`}>
                            <ImagePlus className="size-4" aria-hidden="true" /> {copy.chooseFile}
                            <input
                                className="sr-only"
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                disabled={busy}
                                onChange={(event) => {
                                    const file = event.currentTarget.files?.[0];
                                    event.currentTarget.value = "";
                                    if (!file) return;
                                    setCameraError(false);
                                    closeCamera();
                                    void flow.selectPhoto(() => prepareCameraFile(file), "SCREENSHOT_PICKER", copy.imageError);
                                }}
                            />
                        </label>
                        {cameraStatus === "closed" ? (
                            <button type="button" className={button} disabled={busy} onClick={() => void startCamera()}>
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
                        <div className="rounded-2xl border-2 border-dashed border-indigo-200 bg-indigo-50/40 p-5 text-center dark:border-slate-600">
                            <ImagePlus className="mx-auto mb-2 size-9 text-indigo-500" aria-hidden="true" />
                            <p className="text-sm font-semibold">{copy.preview}</p>
                            <span className="text-xs">JPEG · PNG · WebP</span>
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
                        <Image src={flow.photo.url} width={flow.photo.width} height={flow.photo.height}
                            alt={copy.preview} unoptimized className="max-h-96 w-full rounded-xl object-contain" />
                    )}
                    {cameraError && <p role="alert" className="text-sm text-red-600 dark:text-red-300">{copy.captureError}</p>}
                    <div className="flex flex-wrap items-end gap-3">
                        <label className="flex grow flex-col gap-1 text-sm font-medium">
                            {copy.language}
                            <select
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
                            </select>
                        </label>
                        <button type="button" className={action} disabled={!flow.photo || busy}
                            onClick={() => { closeCamera(); void flow.recognize(); }}>
                            {copy.readText}
                        </button>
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
                                <button type="button" className={action} disabled={!flow.canTranslate || busy}
                                    onClick={() => void flow.translate()}>
                                    {copy.translate}
                                </button>
                            </div>
                            <ul className="max-h-[32rem] space-y-3 overflow-y-auto">
                                {flow.segments.map((segment) => {
                                    const result = flow.translations.get(segment.id);
                                    return (
                                        <li key={segment.id} className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                                            <label className="flex items-start gap-2 text-sm">
                                                <input type="checkbox" className="mt-1 size-4"
                                                    checked={flow.selectedIds.includes(segment.id)}
                                                    disabled={busy || !isCameraBatchValid([segment])}
                                                    onChange={(event) => flow.setSelected(segment.id, event.currentTarget.checked)} />
                                                <span className="break-words">{segment.text}</span>
                                            </label>
                                            {result && (
                                                <div className="space-y-2 pl-6 text-sm" aria-label={copy.translated}>
                                                    <p className="break-words">{result.text || copy.translationFailed}</p>
                                                    {result.text && (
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
        </main>
    );
}
