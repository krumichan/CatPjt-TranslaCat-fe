"use client";

import { useTranslations } from "next-intl";
import { Choice } from "@/components/common/Choice";
import { FileArchive, ImageUp } from "lucide-react";
import { useId, useState, type FormEvent } from "react";

import { cn } from "@/lib/utils";
import {
    IMAGE_LANGUAGES,
    MAX_IMAGE_COUNT,
    IMAGE_TRANSLATION_LINKS_ENABLED,
    prepareInputSelection,
    type ImageLanguage,
    type InputSelection,
    type SourceKind,
} from "@/features/image-translation/model";
import type { ImageTranslationMessages } from "@/features/image-translation/messages";

export const panelStyle = "tc-panel rounded-[18px] border border-[var(--tc-ocean-border)] bg-[var(--tc-panel)] p-4 sm:p-6";

export const actionButton = "tc-btn tc-fill";
export const quietButton = "tc-btn";

const fieldStyle = "min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900";
const inputKinds: SourceKind[] = IMAGE_TRANSLATION_LINKS_ENABLED ? ["FILES", "ZIP", "LINK"] : ["FILES", "ZIP"];

type InputProps = {
    messages: ImageTranslationMessages;
    busy: boolean;
    onSubmit: (input: InputSelection, source: ImageLanguage, target: ImageLanguage) => void;
};

/** 원본 유형과 언어를 확인한 뒤 페이지 준비에 필요한 파일과 요청을 전달한다. */
export function ImageTranslationInputs({ messages, busy, onSubmit }: InputProps) {
    const nav = useTranslations("Navigation.panel");
    const inputId = useId();
    const [kind, setKind] = useState<SourceKind>("FILES");
    const [files, setFiles] = useState<File[]>([]);
    const [link, setLink] = useState("");
    const [source, setSource] = useState<ImageLanguage>("ja");
    const [target, setTarget] = useState<ImageLanguage>("ko");
    const [error, setError] = useState<string>();
    const hint = { FILES: messages.filesHint, ZIP: messages.zipHint, LINK: messages.linkHint }[kind];

    // 이전 종류와 다를 때만 입력 방식을 변경한다. 새 방식에서는 앞서 선택한 파일·링크와 오류를 지운다.
    function changeKind(next: SourceKind) {
        if (next === kind) return;
        setKind(next);
        setFiles([]);
        setLink("");
        setError(undefined);
    }

    // 같은 검증을 파일 선택과 끌어놓기 모두에 적용한다.
    function selectFiles(selection: FileList | null) {
        setFiles(Array.from(selection ?? []));
        setError(undefined);
    }

    // 브라우저의 기본 폼 제출을 막고 언어와 원본을 검증한다. 유효한 입력만 콜백으로 전달하고 수정 가능한 입력 오류는 폼에 표시한다.
    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        // 같은 언어로 요청하는 경우 입력 변환을 진행하지 않고 언어 오류를 표시한다.
        const selection = source === target ? "languagePair" : prepareInputSelection(kind, files, link);
        if (typeof selection === "string") {
            setError(messages.inputErrors[selection]);
            return;
        }
        setError(undefined);
        onSubmit(selection, source, target);
    }

    return (
        <form onSubmit={submit} className="tc-split b-webtoon">
            <section className="tc-panel space-y-4">
                <h2>{nav("importFiles")}</h2>
                <div className="tc-tabs">
                    {inputKinds.map((option) => (
                        <button
                            key={option}
                            type="button"
                            disabled={busy}
                            aria-pressed={option === kind}
                            onClick={() => changeKind(option)}
                            data-testid={"image-translation-source-" + option}
                            className={cn(quietButton, option === kind && "border-blue-700 bg-blue-50 text-blue-900 dark:border-blue-400 dark:bg-blue-950 dark:text-blue-100")}
                        >
                            {messages.sources[option]}
                        </button>
                    ))}
                </div>

                {kind === "LINK" ? (
                    <label className="grid gap-2 font-semibold">
                        {messages.linkLabel}
                        <input
                            data-testid="image-translation-link"
                            type="url"
                            className={fieldStyle}
                            value={link}
                            disabled={busy}
                            maxLength={2048}
                            onChange={(event) => setLink(event.target.value)}
                            aria-describedby={inputId + "-hint"}
                        />
                    </label>
                ) : (
                    <label
                        className={cn(
                            "tc-drop flex min-h-29 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed",
                            "border-slate-300 px-4 py-5 text-center focus-within:border-blue-600 hover:border-blue-500 dark:border-slate-600",
                        )}
                        onDragOver={(event) => event.preventDefault()}
                        onDrop={(event) => {
                            event.preventDefault();
                            if (!busy) selectFiles(event.dataTransfer.files);
                        }}
                    >
                        {kind === "ZIP" ? <FileArchive size={18} aria-hidden /> : <ImageUp size={18} aria-hidden />}
                        <span className="font-semibold">{messages.filesLabel}</span>
                        {files.length > 0 && (
                            <span className="max-w-full break-all text-sm text-slate-600 dark:text-slate-300">
                                {files.length === 1 && files[0].name}
                                {kind === "FILES" && (
                                    <span className="block font-semibold tabular-nums" role="status">
                                        {messages.included} {files.length} / {MAX_IMAGE_COUNT}
                                    </span>
                                )}
                            </span>
                        )}
                        <input
                            key={kind}
                            data-testid="image-translation-file"
                            type="file"
                            className="sr-only"
                            accept={kind === "ZIP" ? ".zip,application/zip" : ".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"}
                            multiple={kind === "FILES"}
                            disabled={busy}
                            aria-describedby={inputId + "-hint"}
                            onChange={(event) => selectFiles(event.target.files)}
                        />
                    </label>
                )}
                <p id={inputId + "-hint"} className="text-sm text-slate-600 dark:text-slate-300">{hint}</p>

                <div className="b-webtoon-language">
                    <label className="grid gap-2 font-semibold">
                        {messages.sourceLanguage}
                        <Choice
                            data-testid="image-translation-source-language"
                            value={source}
                            className={fieldStyle}
                            disabled={busy}
                            onChange={(event) => setSource(event.target.value as ImageLanguage)}
                        >
                            {IMAGE_LANGUAGES.map((language) => <option key={language} value={language}>{messages.languages[language]}</option>)}
                        </Choice>
                    </label>
                    <label className="grid gap-2 font-semibold">
                        {messages.targetLanguage}
                        <Choice
                            data-testid="image-translation-target-language"
                            value={target}
                            className={fieldStyle}
                            disabled={busy}
                            onChange={(event) => setTarget(event.target.value as ImageLanguage)}
                        >
                            {IMAGE_LANGUAGES.map((language) => <option key={language} value={language}>{messages.languages[language]}</option>)}
                        </Choice>
                    </label>
                </div>

            </section>
            <section className="tc-panel space-y-4">
                <h2 className="b-page-count">{nav("pageOrder")}
                    {kind === "FILES" && files.length > 0 && <span>{files.length}</span>}
                </h2>
                {kind !== "LINK" && (
                    <ol className="b-page-list">
                        {files.map((file, index) => (
                            <li key={index} className="b-row">
                                <span>{index + 1} · {file.name}</span>
                            </li>
                        ))}
                    </ol>
                )}
                {error && <p role="alert" className="text-sm font-semibold text-red-700 dark:text-red-300">{error}</p>}
                <button type="submit" data-testid="image-translation-prepare" disabled={busy} className={actionButton}>{messages.prepare}</button>
            </section>
        </form>
    );
}
