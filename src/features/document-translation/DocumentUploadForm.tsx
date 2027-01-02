"use client";

import { Choice } from "@/components/common/Choice";
import { FileText, Info, Languages } from "lucide-react";
import { useEffect, useId, useRef, useState, type DragEvent, type FormEvent } from "react";

import { Mascot } from "@/components/service-select/Mascot";
import { useRouter } from "@/navigation";
import {
    createDocumentJob,
    DocumentRequestError,
    isUncertainDocumentMutation,
} from "@/services/document-translation/documentTranslationService";

import { documentErrorMessage, type DocumentTranslationCopy } from "./messages";
import { DocumentSteps } from "./DocumentSteps";
import {
    DOCUMENT_FORMATS,
    DOCUMENT_LANGUAGE_OPTIONS,
    documentJobPath,
    documentUploadError,
    type DocumentLanguage,
    type DocumentSourceLanguage,
} from "./model";
import { DOCUMENT_PANEL, DOCUMENT_PRIMARY_BUTTON } from "./styles";

const FIELD_CLASS =
    "min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-500 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 disabled:opacity-60";

type Props = { loginSessionId: string; copy: DocumentTranslationCopy };

/** 선택 내용과 접수 멱등 키를 현재 화면의 메모리에서만 관리한다. */
export function DocumentUploadForm({ loginSessionId, copy }: Props) {
    const router = useRouter();
    const inputId = useId();
    const [file, setFile] = useState<File>();
    const [source, setSource] = useState<DocumentSourceLanguage>("auto");
    const [target, setTarget] = useState<DocumentLanguage | "">("");
    const [error, setError] = useState<string>();
    const [retryAt, setRetryAt] = useState<number>();
    const [uploading, setUploading] = useState(false);
    const pending = useRef<AbortController | null>(null);
    const requestKey = useRef<string | null>(null);
    const sameLanguage = target !== "" && source === target;

    useEffect(() => () => pending.current?.abort(), []);

    useEffect(() => {
        if (retryAt === undefined) {
            return;
        }
        const timer = setTimeout(() => setRetryAt(undefined), Math.max(0, retryAt - Date.now()));
        return () => clearTimeout(timer);
    }, [retryAt]);

    // 입력을 바꾸면 이전 접수 키를 새 요청에 적용하지 않는다.
    function changeSelection() {
        requestKey.current = null;
        setError(undefined);
    }

    // 드래그와 파일 선택에 같은 제약을 적용하고 파일 한 개만 유지한다.
    function chooseFiles(files: FileList | null) {
        if (!files?.length || pending.current) {
            return;
        }
        changeSelection();
        const selected = files[0];
        const invalid = files.length > 1 ? "TOO_MANY_FILES" : documentUploadError(selected);
        setError(invalid);
        setFile(invalid ? undefined : selected);
    }

    // 브라우저가 문서를 페이지 대신 열지 않게 하고 선택 규칙으로 전달한다.
    function handleDrop(event: DragEvent<HTMLLabelElement>) {
        event.preventDefault();
        chooseFiles(event.dataTransfer.files);
    }

    // 응답을 잃은 경우 파일과 언어 조합을 그대로 두고 같은 키로만 재전송한다.
    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!file || !target || sameLanguage || pending.current || retryAt !== undefined) {
            return;
        }
        const controller = new AbortController();
        pending.current = controller;
        setUploading(true);
        setError(undefined);

        try {
            const key = requestKey.current ??= crypto.randomUUID();
            const job = await createDocumentJob(
                { file, sourceLanguage: source, targetLanguage: target },
                key,
                { loginSessionId, signal: controller.signal },
            );
            controller.signal.throwIfAborted();
            router.push(documentJobPath(job.jobId));
        } catch (failure) {
            if (!controller.signal.aborted) {
                if (!isUncertainDocumentMutation(failure)) {
                    requestKey.current = null;
                }
                setError(failure instanceof DocumentRequestError ? failure.code : "NETWORK");
                if (failure instanceof DocumentRequestError && failure.retryAt !== undefined) {
                    setRetryAt(failure.retryAt);
                }
            }
        } finally {
            if (!controller.signal.aborted) {
                pending.current = null;
                setUploading(false);
            }
        }
    }

    return (
        <form className="tc-split tc-document" onSubmit={(event) => void submit(event)}>
            <fieldset disabled={uploading} className={DOCUMENT_PANEL + " space-y-4"}>
                <div>
                    <p className="sr-only">{copy.file}</p>
                    <label
                        htmlFor={inputId}
                        onDragOver={(event) => event.preventDefault()}
                        onDrop={handleDrop}
                        className="tc-drop cursor-pointer"
                    >
                        <Mascot scene="document" className="h-24 w-36" />
                        {copy.chooseFile}
                        <input
                            id={inputId}
                            type="file"
                            className="sr-only"
                            accept={DOCUMENT_FORMATS.map((format) => "." + format).join(",")}
                            aria-describedby={inputId + "-limit"}
                            onChange={(event) => {
                                chooseFiles(event.currentTarget.files);
                                event.currentTarget.value = "";
                            }}
                        />

                    </label>
                    {file && (
                        <div className="mt-3 flex items-center gap-3 text-sm" role="status">
                            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-200">
                                <FileText className="size-5" aria-hidden="true" />
                            </span>
                            <div className="min-w-0">
                                <p className="break-all font-semibold">{file.name}</p>
                                <p className="text-xs text-slate-600 dark:text-slate-300">
                                    {copy.currentFile} · {Math.ceil(file.size / 1024)} KiB
                                </p>
                            </div>
                        </div>
                    )}
                </div>
                <div className="tc-language-rows">
                    <label className="grid items-center gap-2 text-sm font-semibold sm:grid-cols-[1fr_minmax(0,60%)]">
                        <span>{copy.sourceLanguage}</span>
                        <Choice className={FIELD_CLASS} value={source} onChange={(event) => {
                            changeSelection();
                            setSource(event.target.value as DocumentSourceLanguage);
                        }}>
                            <option value="auto">{copy.languages.auto}</option>
                            {DOCUMENT_LANGUAGE_OPTIONS.map((language) => (
                                <option key={language} value={language}>{copy.languages[language]}</option>
                            ))}
                        </Choice>
                    </label>
                    <label className="grid items-center gap-2 text-sm font-semibold sm:grid-cols-[1fr_minmax(0,60%)]">
                        <span>{copy.targetLanguage}</span>
                        <Choice className={FIELD_CLASS} value={target} onChange={(event) => {
                            changeSelection();
                            setTarget(event.target.value as DocumentLanguage | "");
                        }}>
                            <option value="">{copy.chooseLanguage}</option>
                            {DOCUMENT_LANGUAGE_OPTIONS.map((language) => (
                                <option key={language} value={language}>{copy.languages[language]}</option>
                            ))}
                        </Choice>
                    </label>
                </div>
                <p id={inputId + "-limit"} className="tc-note">
                    <Info size={16} aria-hidden />
                    {copy.fileLimit}
                </p>
            </fieldset>

            <section className={DOCUMENT_PANEL + " space-y-4"}>
                <div className="flex items-center justify-between gap-2">
                    <h2 className="text-lg font-bold">{copy.stage}</h2>
                    <span className="rounded-lg bg-[var(--tc-soft)] px-2 py-1 text-xs font-semibold text-[var(--tc-primary)]">
                        {copy.steps.upload}
                    </span>
                </div>
                <DocumentSteps copy={copy} stage="upload" blocked={!!error} />
                <dl className="divide-y divide-[var(--tc-ocean-border)]">
                    {[copy.segmentProgress, copy.elapsed].map((name) => (
                        <div key={name} className="flex items-center justify-between gap-3 py-3 font-semibold">
                            <dt>{name}</dt>
                            <dd>—</dd>
                        </div>
                    ))}
                </dl>
                <p className="tc-note"><Info size={16} aria-hidden />{copy.description}</p>
                {(error || sameLanguage) && (
                    <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-300">
                        {documentErrorMessage(copy, error ?? "INVALID_LANGUAGE_PAIR")}
                    </p>
                )}
                {retryAt !== undefined && <p className="text-sm text-slate-600 dark:text-slate-300">{copy.retryLater}</p>}
                <div className="flex justify-end">
                    <button
                        type="submit"
                        disabled={!file || !target || sameLanguage || uploading || retryAt !== undefined}
                        className={DOCUMENT_PRIMARY_BUTTON}
                    >
                        <Languages aria-hidden size={17} />
                        {uploading ? copy.uploading : copy.start}
                    </button>
                </div>
            </section>
        </form>
    );
}
