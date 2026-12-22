import { useEffect, useRef, useState } from "react";

import { useRouter } from "@/navigation";
import {
    cancelDocumentJob,
    DocumentRequestError,
    isUncertainDocumentMutation,
    readDocumentJob,
    readDocumentResult,
    retryDocumentJob,
} from "@/services/document-translation/documentTranslationService";

import { documentActions, documentJobPath, documentResultFileName, isActiveDocumentJob, type DocumentJob } from "./model";

type Action = "cancel" | "retry" | "download";

// 다운로드 이름으로 Blob을 브라우저에 넘기고 클릭에 쓴 링크를 뗀 뒤 임시 URL을 해제한다.
function handOffToBrowser(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.append(link);

    // 브라우저가 소비할 링크를 붙인 뒤 클릭하고, 클릭이 실패해도 만들어 둔 자원을 정리한다.
    try {
        link.click();
    } finally {
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
    }
}

/** 상태 조회·취소·재시도·전체 다운로드를 현재 작업과 로그인 세션에 귀속한다. */
export function useDocumentJob(jobId: string, loginSessionId: string) {
    const router = useRouter();
    const [job, setJob] = useState<DocumentJob>();
    const [statusError, setStatusError] = useState<string>();
    const [actionError, setActionError] = useState<string>();
    const [action, setAction] = useState<Action>();
    const [retryAt, setRetryAt] = useState<number>();
    const [delivery, setDelivery] = useState<"idle" | "checking" | "downloaded">("idle");
    const [revision, setRevision] = useState(0);
    const [now, setNow] = useState(() => Date.now());
    const pending = useRef<AbortController | null>(null);
    const retryKey = useRef<string | null>(null);
    const pollRetryAt = useRef<number | undefined>(undefined);
    const pausesPolling = action !== undefined || delivery === "downloaded";

    useEffect(() => () => pending.current?.abort(), []);

    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), 1_000);
        return () => clearInterval(timer);
    }, []);

    useEffect(() => {
        if (pausesPolling) {
            return;
        }

        // 다른 조작이 들어오거나 상태 조회가 재개되기 전에 이 요청의 취소와 화면 상태를 먼저 소유한다.
        const controller = new AbortController();
        let timer: ReturnType<typeof setTimeout>;
        let failures = 0;

        // 현재 로그인과 작업 전용의 상태 조회 한 건을 수행한다. 다음 조회는 같은 세대와 활성 상태에서만 예약한다.
        async function readStatus() {
            let delay = 2_000;
            try {
                const snapshot = await readDocumentJob(jobId, { loginSessionId, signal: controller.signal });
                controller.signal.throwIfAborted();
                setJob(snapshot);
                setDelivery("idle");
                setStatusError(undefined);
                pollRetryAt.current = undefined;
                failures = 0;
                if (!isActiveDocumentJob(snapshot.status)) {
                    return;
                }
            } catch (failure) {
                if (controller.signal.aborted || (failure instanceof DOMException && failure.name === "AbortError")) {
                    return;
                }
                failures++;
                const apiError = failure instanceof DocumentRequestError ? failure : undefined;
                setStatusError(apiError?.code ?? "NETWORK");
                pollRetryAt.current = apiError?.retryAt;

                // 권한·존재 오류에는 이전 응답을 숨기고, 연결 오류에만 백오프한다.
                if (apiError && apiError.status < 500 && apiError.status !== 429) {
                    setJob(undefined);
                    return;
                }
                delay = Math.max(
                    Math.min(2_000 * 2 ** failures, 30_000),
                    (apiError?.retryAt ?? 0) - Date.now(),
                );
            }

            // 응답 또는 오류를 처리한 뒤에만 다음 요청을 예약해 상태 조회가 겹치지 않게 한다.
            timer = setTimeout(() => void readStatus(), delay);
        }

        // 수동 상태 확인도 서버가 지정한 대기 시간을 앞당기지 않는다.
        const firstDelay = Math.max(revision === 0 ? 1_000 : 0, (pollRetryAt.current ?? 0) - Date.now());
        timer = setTimeout(() => void readStatus(), firstDelay);
        return () => {
            controller.abort();
            clearTimeout(timer);
        };
    }, [jobId, loginSessionId, pausesPolling, revision]);

    // 서버 상태가 바뀌었거나 사용자가 다시 요청한 경우 현재 작업을 즉시 읽는다.
    function refresh() {
        setStatusError(undefined);
        setRevision((previous) => previous + 1);
    }

    /** 현재 작업의 취소·재시도·다운로드를 실행한다. 요청은 한 번에 하나이며 결과는 로그인 세대가 유지될 때만 화면에 반영한다. */
    async function execute(nextAction: Action) {
        if (!job || pending.current || (retryAt !== undefined && retryAt > Date.now())) {
            return;
        }

        // 표시용 시계는 초 단위이므로 클릭 순간에 실제 기한과 수령 여부를 다시 확인한다.
        const available = documentActions(job, Date.now(), delivery);
        if ((nextAction === "download" && !available.canDownload)
            || (nextAction === "cancel" && !available.canCancel)
            || (nextAction === "retry" && !available.canRetry)) return;

        const controller = new AbortController();
        pending.current = controller;
        setAction(nextAction);
        setActionError(undefined);
        const request = { loginSessionId, signal: controller.signal };

        try {
            if (nextAction === "download") {
                const blob = await readDocumentResult(job, request);
                controller.signal.throwIfAborted();
                handOffToBrowser(blob, documentResultFileName(job));
                setDelivery("downloaded");
            } else if (nextAction === "cancel") {
                const updated = await cancelDocumentJob(jobId, request);
                controller.signal.throwIfAborted();
                setJob(updated);
                refresh();
            } else {
                // 결과를 확인하지 못한 재시도는 같은 요청 키를 이어 써 서버에 새 작업이 중복 생성되는 것을 막는다.
                const key = retryKey.current ??= crypto.randomUUID();
                const created = await retryDocumentJob(jobId, key, request);
                controller.signal.throwIfAborted();
                router.push(documentJobPath(created.jobId));
            }
        } catch (failure) {
            if (!controller.signal.aborted) {
                const apiError = failure instanceof DocumentRequestError ? failure : undefined;

                // 확정 실패만 재시도 키를 비운다. 결과 불명이라면 같은 작업을 조회할 수 있게 기존 키를 보존한다.
                if (nextAction === "retry" && !isUncertainDocumentMutation(failure)) {
                    retryKey.current = null;
                }
                setActionError(apiError?.code ?? (nextAction === "download" ? "INCOMPLETE_DOWNLOAD" : "NETWORK"));
                setRetryAt(apiError?.retryAt);
                // 전송 도중 서버가 결과를 이미 소진할 수 있다. 상태 확인이 실패해도 기존 링크는 잠근다.
                if (nextAction === "download") {
                    setDelivery("checking");
                    pollRetryAt.current = apiError?.retryAt;
                    refresh();
                } else if (apiError?.status === 409 || apiError?.status === 410) {
                    refresh();
                }
            }
        } finally {
            if (!controller.signal.aborted) {
                pending.current = null;
                setAction(undefined);
            }
        }
    }

    return {
        job, statusError, actionError, action, now, delivery, refresh, execute,
        waitBeforeAction: retryAt !== undefined && retryAt > now,
    };
}
