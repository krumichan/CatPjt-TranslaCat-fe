"use client";

import { useEffect, useRef, useState } from "react";

import {
    changeImageJob,
    createImageJob,
    getImageJob,
    ImageTranslationRequestError,
    uploadImageFiles,
} from "@/services/image-translation/imageTranslationService";

import { imageUploadActions, isImageJobPolling, type CreateImageJob, type ImageJob, type InputSelection } from "./model";

type JobAction = "prepare" | "start" | "cancel" | "retry" | "restart";
type ActionBody = { pageIds: string[]; revision: number };

type ReadFailure = { type: "read"; error: unknown };
type WorkFailure = { type: "action" | "upload"; error: unknown };

type UploadProgress = { done: number; total: number };

// URL에 현재 작업 ID만 기록하거나 지운다. 브라우저의 기존 탐색 이력을 교체한다.
function updateJobUrl(jobId?: string) {
    const url = new URL(window.location.href);
    if (jobId) url.searchParams.set("job", jobId);
    else url.searchParams.delete("job");
    window.history.replaceState(null, "", url);
}

// 상태 조회나 작업 요청이 현재 신호 또는 AbortError로 취소됐는지 판정한다.
function isAborted(signal: AbortSignal, error: unknown): boolean {
    return signal.aborted || (error instanceof DOMException && error.name === "AbortError");
}

// 재시도 전에 응답을 잃었을 수 있는 요청인지 구분한다.
function isAmbiguous(error: unknown): boolean {
    return !(error instanceof ImageTranslationRequestError) || error.status === 429 || error.status >= 500;
}

/** 업로드·작업 진행·복귀를 한 로그인 세션과 작업 ID 안에서 관리한다. */
export function useImageJob(initialJobId: string | undefined, sessionId: string | undefined) {
    const [jobId, setJobId] = useState(initialJobId);
    const [job, setJob] = useState<ImageJob>();
    const [refresh, setRefresh] = useState(0);
    const [busy, setBusy] = useState(false);
    const [readFailure, setReadFailure] = useState<ReadFailure>();
    const [workFailure, setWorkFailure] = useState<WorkFailure>();
    const [uploadProgress, setUploadProgress] = useState<UploadProgress>();
    const activeWork = useRef<AbortController | null>(null);
    const pendingInput = useRef<InputSelection | null>(null);
    const currentJobId = useRef(initialJobId);
    const requestKeys = useRef(new Map<string, string>());
    const shouldPoll = isImageJobPolling(job?.status);

    // 화면을 닫거나 로그인 세션이 바뀌면 미완료 업로드와 상태 변경 요청을 중단한다.
    useEffect(() => () => activeWork.current?.abort(), []);

    useEffect(() => {
        if (!jobId) return;
        const controller = new AbortController();
        let timer: ReturnType<typeof setTimeout> | undefined;
        let failures = 0;

        // 현재 작업의 스냅샷을 순차 조회한다. 다른 작업·오래된 리비전은 적용하지 않고, 읽기 실패의 종류에 따라 중단하거나 다음 조회를 예약한다.
        async function readStatus(id: string) {
            let interval = 1_000;
            try {
                // 응답을 받은 뒤 취소와 작업 ID를 확인해야 다른 화면으로 이동한 뒤 도착한 이전 결과를 반영하지 않는다.
                const result = await getImageJob(id, { sessionId, signal: controller.signal });
                if (controller.signal.aborted || currentJobId.current !== result.jobId) return;
                setJob((previous) => previous && previous.revision > result.revision ? previous : result);
                setReadFailure(undefined);
                failures = 0;
                if (!isImageJobPolling(result.status) && !shouldPoll) return;
            } catch (error) {
                if (isAborted(controller.signal, error) || currentJobId.current !== id) return;
                setReadFailure({ type: "read", error });
                failures += 1;

                // 권한·소유권·만료 오류는 재조회하지 않는다. 불안정한 연결은 제한적으로 다시 읽는다.
                const status = error instanceof ImageTranslationRequestError ? error.status : undefined;
                if (status === 401 || status === 403 || status === 404 || status === 410) {
                    setJob(undefined);
                    return;
                }
                if (!shouldPoll && failures >= 3) return;
                const wait = error instanceof ImageTranslationRequestError ? error.retryAfterSeconds : undefined;
                interval = wait ? Math.min(wait, 60) * 1_000 : Math.min(1_000 * 2 ** failures, 15_000);
            }

            // 조회와 백오프가 끝난 뒤 다음 실행을 한 번만 예약해 요청이 겹치지 않게 한다.
            timer = setTimeout(() => void readStatus(id), interval);
        }

        void readStatus(jobId);
        return () => {
            controller.abort();
            clearTimeout(timer);
        };
    }, [jobId, refresh, sessionId, shouldPoll]);

    // 사용자가 작업을 명시적으로 다시 열면 이전 요청의 실패를 숨기고 최신 상태를 읽는다.
    function refreshJob() {
        setReadFailure(undefined);
        setRefresh((value) => value + 1);
    }

    // 동시에 한 작업만 실행하도록 AbortController를 등록하고 진행 표시를 켠다. 이미 작업이 있으면 undefined를 반환한다.
    function beginWork(): AbortController | undefined {
        if (activeWork.current) return;
        const controller = new AbortController();
        activeWork.current = controller;
        setWorkFailure(undefined);
        setBusy(true);
        return controller;
    }

    // 먼저 완료된 상태 조회가 있으면 수정 응답이 이전 리비전으로 되돌리지 않게 한다.
    function publish(snapshot: ImageJob) {
        setJob((previous) => (
            previous?.jobId === snapshot.jobId && previous.revision > snapshot.revision ? previous : snapshot
        ));
    }

    // 스코프에 연결된 멱등 키로 요청하고 성공 응답을 반환한다. 결과를 확정할 수 없는 네트워크·429·서버 오류에서는 키를 보존한다.
    async function sendMutation(scope: string, run: (key: string) => Promise<ImageJob>): Promise<ImageJob> {
        // 같은 논리 작업이 재시도되면 기존 키를 사용하고, 키가 없을 때만 새로 발급한다.
        let key = requestKeys.current.get(scope);
        if (!key) {
            key = crypto.randomUUID();
            requestKeys.current.set(scope, key);
        }

        try {
            const response = await run(key);
            requestKeys.current.delete(scope);
            return response;
        } catch (error) {
            // 서버 처리가 확정적으로 실패했을 때만 키를 폐기한다. 응답을 잃었을 수 있는 접수는 같은 키로 복구한다.
            if (!isAmbiguous(error)) requestKeys.current.delete(scope);
            throw error;
        }
    }

    // 자신이 시작한 작업을 마무리한다. 이전 작업이 나중에 끝나도 현재 작업의 참조와 진행 표시를 지우지 않는다.
    function finishWork(controller: AbortController) {
        if (activeWork.current !== controller) return;
        activeWork.current = null;
        if (!controller.signal.aborted) setBusy(false);
    }

    // 선택 입력과 언어로 작업을 접수하고, 필요한 파일을 모두 전송한 다음 준비를 요청한다. 이미지 번역 시작은 페이지 검토 후 별도로 수행한다.
    async function submit(
        input: InputSelection,
        sourceLanguage: CreateImageJob["sourceLanguage"],
        targetLanguage: CreateImageJob["targetLanguage"],
        resume?: ImageJob,
    ) {
        const controller = beginWork();
        if (!controller) return;
        const request = { sessionId, signal: controller.signal };
        const payload = { source: input.source, sourceLanguage, targetLanguage };
        let stage: WorkFailure["type"] = "action";
        setUploadProgress(undefined);

        try {
            // 중단된 전송은 같은 작업의 원본에만 이어 쓴다. 새 작업이나 추가 슬롯은 만들지 않는다.
            const created = resume ?? await sendMutation(
                JSON.stringify(payload),
                (key) => createImageJob(payload, key, request)
            );
            request.signal.throwIfAborted();
            currentJobId.current = created.jobId;
            setJobId(created.jobId);
            publish(created);
            updateJobUrl(created.jobId);
            if (input.source.kind === "LINK") return;

            // 업로드 완료 후 서버가 원본을 검증하고 페이지 후보를 만든다.
            stage = "upload";
            pendingInput.current = input;
            setUploadProgress({ done: 0, total: input.files.size });
            await uploadImageFiles(created.uploads ?? [], input.files, request.signal, (done) => {
                if (!request.signal.aborted) setUploadProgress({ done, total: input.files.size });
            });

            // 모든 파일 전송을 마친 뒤 준비 요청을 보낸다. 완료 이후의 오류는 전송 오류와 구분한다.
            pendingInput.current = null;
            stage = "action";
            const prepared = await sendMutation(created.jobId + "/prepare", (key) => (
                changeImageJob(created.jobId, "prepare", key, request)
            ));
            request.signal.throwIfAborted();
            publish(prepared);
        } catch (error) {
            if (!isAborted(request.signal, error)) {
                setWorkFailure({ type: stage, error });
                if (currentJobId.current) refreshJob();
            }
        } finally {
            finishWork(controller);
        }
    }

    // 선택한 상태 변경을 현재 작업에 적용하고 서버가 반환한 리비전을 이어간다.
    async function act(action: JobAction, body?: ActionBody) {
        if (!job) return;
        const upload = imageUploadActions(job, !!pendingInput.current);
        if (action === "restart" && !upload.incomplete) return;

        // 같은 탭에 남은 파일만 다시 보낸다. 새로고침 후에는 서버에 이미 도착한 입력을 확인한다.
        if (action === "prepare" && !upload.canPrepare) {
            if (upload.canContinue && pendingInput.current) {
                return submit(pendingInput.current, job.sourceLanguage, job.targetLanguage, job);
            }
            return;
        }

        const controller = beginWork();
        if (!controller) return;
        const request = { sessionId, signal: controller.signal };

        // 짧은 재요청에는 키를 공유하고 리비전 충돌의 경우 서버의 최신 상태를 적용한다.
        const scope = job.jobId + "/" + action + (body ? JSON.stringify(body) : "");
        try {
            const result = await sendMutation(scope, (key) => action === "restart"
                ? changeImageJob(job.jobId, "cancel", key, request, { ifIncomplete: true })
                : changeImageJob(job.jobId, action, key, request, body));
            if (currentJobId.current !== result.jobId || request.signal.aborted) return;

            // 취소 응답이 유실되거나 완료와 경합하면 작업 주소를 남겨 최신 결과를 확인할 수 있게 한다.
            if (action === "restart" && result.status === "CANCELLED") resetJob();
            else publish(result);
        } catch (error) {
            if (isAborted(request.signal, error)) return;
            setWorkFailure({ type: "action", error });
            if (action === "restart" || (error instanceof ImageTranslationRequestError && error.status === 409)) {
                refreshJob();
            }
        } finally {
            finishWork(controller);
        }
    }

    // 현재 작업 ID, 상태·오류·전송 수와 멱등 키를 지운 뒤 URL을 새 작업 화면 상태로 맞춘다.
    function resetJob() {
        // 늦은 응답을 적용하지 않도록 현재 작업 ID를 먼저 비운다.
        currentJobId.current = undefined;
        pendingInput.current = null;
        setJobId(undefined);
        setJob(undefined);
        setReadFailure(undefined);
        setWorkFailure(undefined);
        setUploadProgress(undefined);
        requestKeys.current.clear();
        updateJobUrl();
    }

    // 아직 서버 상태가 불명확한 작업을 무시하고 새 작업을 만들지 않는다.
    function newJob() {
        if (busy || (job && !imageUploadActions(job).canReset)) return;
        if (!job && !(readFailure?.error instanceof ImageTranslationRequestError
            && [404, 410].includes(readFailure.error.status))) return;
        resetJob();
    }

    return { jobId, job, busy, readFailure, workFailure, uploadProgress, submit, act, resetJob: newJob, refreshJob };
}
