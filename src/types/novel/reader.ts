import type { NovelTargetLanguage } from "@/features/novel/translationLanguage";

export type NovelLanguage = "ja" | "ko" | "en";
export type ReadingMode = "all" | "single" | "from";
export type SegmentStatus = "PENDING" | "SUCCEEDED" | "FAILED";
export type ReaderState = "SOURCE_READY" | "QUEUED" | "RUNNING" | "PARTIAL" | "SUCCEEDED" | "FAILED" | "CANCELLED";

export interface NovelSegment {
    id: string;
    paragraphId: string;
    order: number;
    paragraphIndex: number;
    startOffset: number;
    endOffset: number;
    rawJa: string;
    plainJa: string;
    ko: string | null;
    translatedText?: string | null;
    targetLanguage?: NovelTargetLanguage;
    status: SegmentStatus;
    errorCode: string | null;
    rubyTokens?: { startOffset: number; endOffset: number; text: string; reading: string }[];
}

export interface ReaderSnapshot {
    targetLanguage?: NovelTargetLanguage;
    revision: string;
    segmentationVersion: string;
    title: { rawJa: string; ja: string; ko: string | null; translatedText?: string | null; targetLanguage?: NovelTargetLanguage };
    pagerInfo: { prevIdentifier: string | null; nextIdentifier: string | null; listIdentifier: string } | null;
    segments: NovelSegment[];
    totalSegments: number;
    completedSegments: number;
    state: ReaderState;
    jobId: string | null;
    eventSequence: number;
    durableComplete: boolean;
    traceId?: string;
    runTraceId?: string;
    audioPolicyVersion?: string;
    policyVersion?: string;
    glossaryVersion?: string;
    transport?: NovelTransportTiming;
    execution?: { executionDeadlineMs?: number; jobElapsedMs?: number; profileIdentity?: string };
    timings?: { sourceFetchIncluded?: boolean };
    initialAttemptState?: ReaderState;
    recovery?: { repairId: string; state: ReaderState; targetIds: string[]; committedIds: string[]; errorCode: string | null; traceId: string } | null;
}

export interface RepairTimings {
    waitingForJob?: boolean;
    requestedFrom?: { jobId: string; eventSequence: number };
    traceId: string;
    runTraceId?: string;
    repairId?: string;
    disposition?: "REQUESTED" | "JOINED" | "REUSED_READY";
    targetIds: string[];
    startedAt: number;
    committedObservedMs?: number;
    repairReadyMs?: number;
    delayed: boolean;
    state: "RUNNING" | "SUCCEEDED" | "FAILED" | "CANCELLED";
    errorCode?: string;
}

/** HTTP 응답으로 확인할 수 있는 음성 요청의 대기 상태다. */
export type NovelAudioWait = "queue" | "pending" | "reconnect";

export interface NovelAudioPart {
    /** 最終応答のサーバー内経過時間と確認済み後続の配信有無。 */
    delivery?: { serverMs?: number; beforeMs?: number; doneMs?: number; verified: boolean };
    revision: string;
    segmentId: string;
    language: NovelLanguage;
    partIndex: number;
    partCount: number;
    blob: Blob;
    durationSeconds?: number;
    cacheHit?: boolean;
    /** 현재 오디오를 공용 TTS가 새로 실행했음을 소설 서비스가 확인한 경우에만 참이다. */
    freshSynthesis?: boolean;
    /** 재생 클릭 시 미리 접수한 조각이 Go에서 앞 조각을 기다린 시간이다. */
    predecessorWaitMs?: number;
    /** 서버가 실제로 합성한 문장 수와 이 문장의 묶음 내 위치(1부터 시작)다. */
    batchSize?: number;
    batchPosition?: number;
    audioPolicyVersion?: string;
    transport?: NovelTransportTiming;
}

export interface NovelTransportTiming {
    traceId?: string;
    requestToHeadersMs: number;
    bodyReadMs: number;
    beDurationMs?: number;
    beAuthDispatchMs?: number;
    upstreamHeadersMs?: number;
    upstreamDurationMs?: number;
    beValidationMs?: number;
}

export interface ReaderTimings {
    firstSource?: number;
    firstTranslation?: number;
    readReady200?: number;
    translations50?: number;
    translations90?: number;
    allTranslations?: number;
    durableComplete?: number;
    durableObserved?: number;
    traceId?: string;
    sourceReadTraceId?: string;
    sourceFetchIncluded?: boolean;
    sourceRequestIncluded?: boolean;
    sourceCached?: boolean;
    origin?: "reader-entry" | "translation-click";
    originDocumentTimeMs?: number;
    documentTimeAtFirstSourceMs?: number;
    progress?: { total: number; completed: number; prefix: number; translatedPrefixChars: number; ratio: number; prefixRatio: number };
    prefixHistory?: { elapsedMs: number; sourceCodePoints: number; ratio: number }[];
    translatedPrefixHistory?: { elapsedMs: number; translatedCodePoints: number }[];
    renderSpans?: { eventSequence: number; elapsedMs: number; applyToPaintMs: number }[];
}
