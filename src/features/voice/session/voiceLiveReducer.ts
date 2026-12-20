import type {
    VoiceChannel,
    VoiceClientChannelState,
    VoiceLivePreview,
    VoiceLiveSegment,
    VoiceLiveState,
    VoicePublicEvent,
} from "@/types/voice";

export type VoiceLiveAction =
    | { type: "RESET" }
    | {
        type: "CHANNEL_STATE";
        channel: VoiceChannel;
        state: VoiceClientChannelState;
    }
    | { type: "EVENT"; event: VoicePublicEvent };

export const INITIAL_VOICE_LIVE_STATE: VoiceLiveState = {
    channelStates: {
        SELF: "DISCONNECTED",
        REMOTE: "DISCONNECTED",
    },
    listening: { SELF: false, REMOTE: false },
    partials: {
        SELF: "",
        REMOTE: "",
    },
    partialUtterances: { SELF: null, REMOTE: null },
    previews: [],
    closedPreviewKeys: { SELF: [], REMOTE: [] },
    segments: [],
};

/** 서버 발화 키를 사용하며, 구 이벤트는 채널과 순서 번호로 식별한다. 두 방식 모두 불가능하면 null이다. */
function segmentKey(event: VoicePublicEvent): string | null {
    if (event.utteranceKey) return event.utteranceKey;
    if (event.channel && event.utteranceSequence !== undefined) {
        return `${event.channel}-${event.utteranceSequence}`;
    }
    return null;
}

/** 같은 채널·발화의 확정 카드로 반영한다. 식별자가 없거나 이미 처리 완료된 카드에는 변화를 주지 않는다. */
function upsertSegment(
    segments: VoiceLiveSegment[],
    event: VoicePublicEvent,
    previews: VoiceLivePreview[],
): VoiceLiveSegment[] {
    const key = segmentKey(event);
    if (!key || !event.channel) return segments;

    const current = segments.find((segment) => segment.channel === event.channel && segment.key === key);
    // 완료된 결과는 늦은 원문 확정이나 중복 이벤트가 덮어쓰지 않는다.
    if (current?.completed) return segments;

    // 원문과 번역 방향이 모두 확인된 경우에만 임시 번역을 유지한다. 실패·언어 변경에는 재사용하지 않는다.
    const errorCode = event.error?.code ?? event.errorCode ?? null;
    const matchingPreview = event.type === "TRANSCRIPT_FINAL" && event.sourceText
        && event.detectedLanguage && event.targetLanguage && !errorCode && !event.translationSkipped
        ? previews.find((preview) => preview.channel === event.channel && preview.key === key
            && preview.sourceText === event.sourceText
            && preview.detectedLanguage === event.detectedLanguage && preview.targetLanguage === event.targetLanguage)
        : undefined;

    // 확정 이벤트에 없는 원문 정보는 현재 카드에서 보완하고 임시 번역은 확정 필드와 분리한다.
    const next: VoiceLiveSegment = {
        key,
        channel: event.channel,
        utteranceSequence: event.utteranceSequence ?? current?.utteranceSequence ?? 0,
        startedAtOffsetMs: event.startedAtOffsetMs ?? current?.startedAtOffsetMs,
        sourceText: event.sourceText ?? current?.sourceText ?? "",
        sourceReadingTokens:
            event.sourceReadingTokens ?? current?.sourceReadingTokens ?? null,
        detectedLanguage:
            event.detectedLanguage ?? current?.detectedLanguage ?? null,
        targetLanguage: event.targetLanguage ?? current?.targetLanguage,
        translatedText: event.type === "TRANSCRIPT_FINAL" ? null : event.translatedText ?? null,
        provisionalTranslation: matchingPreview?.translatedText ?? null,
        translationSkipped:
            event.translationSkipped ?? current?.translationSkipped ?? false,
        errorCode,
        errorStage: event.error?.stage ?? current?.errorStage ?? null,
        latency: event.latency ?? current?.latency ?? null,
        completed:
            event.type === "VOICE_PIPELINE_COMPLETED" ||
            event.type === "VOICE_PIPELINE_FAILED" ||
            current?.completed === true,
    };

    // 두 채널의 완료 순서가 뒤집혀도 먼저 시작한 문장을 최신 발화 위로 올리지 않는다.
    if (!current) {
        const startedAt = next.startedAtOffsetMs;
        const index = startedAt === undefined ? -1 : segments.findIndex((segment) =>
            segment.startedAtOffsetMs !== undefined && segment.startedAtOffsetMs > startedAt);
        if (index < 0) return [...segments, next];
        return [...segments.slice(0, index), next, ...segments.slice(index)];
    }
    return segments.map((segment) => (segment.channel === event.channel && segment.key === key ? next : segment));
}

/** 확정 또는 무음 이벤트와 맞는 임시 카드를 정리한다. 다른 발화의 화면 청취 상태와 소유권은 유지한다. */
function clearMatchingPartial(state: VoiceLiveState, event: VoicePublicEvent): VoiceLiveState {
    const channel = event.channel;
    if (!channel) return state;

    const current = state.partialUtterances[channel];
    const key = segmentKey(event);

    // 식별자가 없는 무음은 현재의 식별된 발화와 연결하지 않는다.
    // 이전 발화의 확정은 해당 카드만 지우고 다음 발화의 소유권을 보존한다.
    const matches = !current
        || (current.key === null && current.sequence === null)
        || (key !== null && current.key === key)
        || (event.utteranceSequence !== undefined
            && current.sequence !== null
            && event.utteranceSequence >= current.sequence);
    const previewKey = key ?? (matches ? current?.key ?? `listening-${channel}` : null);

    // 확정·무음 이후의 임시 응답은 같은 발화를 다시 만들 수 없다.
    const closedPreviewKeys = key !== null && !state.closedPreviewKeys[channel].includes(key)
        ? { ...state.closedPreviewKeys, [channel]: [...state.closedPreviewKeys[channel], key] }
        : state.closedPreviewKeys;
    const clearedPreviews = {
        ...state,
        previews: state.previews.filter((preview) => preview.channel !== channel || preview.key !== previewKey),
        closedPreviewKeys,
    };

    if (!matches) return clearedPreviews;
    return {
        ...clearedPreviews,
        listening: { ...state.listening, [channel]: false },
        partials: { ...state.partials, [channel]: "" },
        partialUtterances: {
            ...state.partialUtterances,
            [channel]: { key, sequence: event.utteranceSequence ?? null },
        },
    };
}

/** 진행 중 발화의 임시 카드를 갱신한다. 종료된 발화와 이전 revision은 되살리지 않으며 늦은 발화가 현재 청취 상태를 바꾸지 못하게 한다. */
function updatePreview(state: VoiceLiveState, event: VoicePublicEvent): VoiceLiveState {
    const channel = event.channel;
    if (!channel) return state;

    const key = segmentKey(event);
    const previewKey = key ?? `listening-${channel}`;
    const current = state.partialUtterances[channel];
    const previous = state.previews.find((preview) => preview.channel === channel && preview.key === previewKey);

    // 최종 원문부터는 확정 번역 경로가 소유한다. 무음의 늦은 partial도 되살리지 않는다.
    if (key !== null && (state.closedPreviewKeys[channel].includes(key)
        || state.segments.some((segment) => segment.channel === channel && segment.key === key))) {
        return state;
    }

    const olderUtterance = event.utteranceSequence !== undefined
        && current?.sequence !== null
        && current?.sequence !== undefined
        && event.utteranceSequence < current.sequence;
    if (olderUtterance && !previous) return state;
    if (event.type === "SPEECH_STARTED" && previous) return state;

    // 임시 이벤트는 누적 스냅샷이다. 늦은 revision과 번역 필드가 빠진 이전 번역을 유지하지 않는다.
    const revision = event.revision ?? null;
    if (event.type === "TRANSCRIPT_PARTIAL" && (
        (revision !== null && (!Number.isInteger(revision) || revision < 1))
        || (previous?.revision !== null && previous?.revision !== undefined
            && (revision === null || revision <= previous.revision))
    )) {
        return state;
    }

    const preview: VoiceLivePreview = {
        key: previewKey,
        channel,
        utteranceSequence: event.utteranceSequence ?? previous?.utteranceSequence ?? null,
        sourceText: event.type === "TRANSCRIPT_PARTIAL" ? event.sourceText ?? "" : "",
        detectedLanguage: event.detectedLanguage,
        targetLanguage: event.targetLanguage,
        translatedText: event.type === "TRANSCRIPT_PARTIAL" ? event.translatedText ?? null : null,
        revision,
    };
    const previews = previous
        ? state.previews.map((item) => item.channel === channel && item.key === previewKey ? preview : item)
        : [...state.previews, preview];

    // 앞 발화의 느린 임시 번역은 해당 카드만 갱신하며 현재 듣는 발화의 소유권을 바꾸지 않는다.
    if (olderUtterance) return { ...state, previews };
    return {
        ...state,
        previews,
        listening: { ...state.listening, [channel]: true },
        partials: { ...state.partials, [channel]: preview.sourceText },
        partialUtterances: {
            ...state.partialUtterances,
            [channel]: { key, sequence: event.utteranceSequence ?? null },
        },
    };
}

/** 채널 상태와 음성 파이프라인 이벤트를 재생 화면 상태로 변환한다. 확정 결과와 현재 청취 중인 임시 발화를 독립적으로 유지한다. */
export function voiceLiveReducer(
    state: VoiceLiveState,
    action: VoiceLiveAction,
): VoiceLiveState {
    switch (action.type) {
        case "RESET":
            return INITIAL_VOICE_LIVE_STATE;
        case "CHANNEL_STATE": {
            // 재접속 sequence는 서버에 저장된 마지막 발화부터 이어진다.
            // 이전 연결의 미확정·무음 발화 번호가 새 partial을 차단하지 않게 소유권만 반납한다.
            const newConnection = action.state === "CONNECTING" || action.state === "RECONNECTING";
            const clearListening = newConnection || action.state === "DISCONNECTED" || action.state === "ERROR";
            return {
                ...state,
                listening: clearListening
                    ? { ...state.listening, [action.channel]: false }
                    : state.listening,
                partials: clearListening
                    ? { ...state.partials, [action.channel]: "" }
                    : state.partials,
                partialUtterances: clearListening
                    ? { ...state.partialUtterances, [action.channel]: null }
                    : state.partialUtterances,
                previews: clearListening
                    ? state.previews.filter((preview) => preview.channel !== action.channel)
                    : state.previews,
                closedPreviewKeys: newConnection
                    ? { ...state.closedPreviewKeys, [action.channel]: [] }
                    : state.closedPreviewKeys,
                channelStates: {
                    ...state.channelStates,
                    [action.channel]: action.state,
                },
            };
        }
        case "EVENT": {
            const event = action.event;
            const channel = event.channel;

            if ((event.type === "SPEECH_STARTED" || event.type === "TRANSCRIPT_PARTIAL") && channel) {
                return updatePreview(state, event);
            }

            if (
                event.type === "TRANSCRIPT_FINAL" ||
                event.type === "VOICE_PIPELINE_COMPLETED" ||
                event.type === "VOICE_PIPELINE_FAILED"
            ) {

                // 확정 이벤트는 같은 발화의 임시 카드를 닫아 늦은 부분 인식이 다시 표시되지 않게 한다.
                return {
                    ...clearMatchingPartial(state, event),
                    segments: upsertSegment(state.segments, event, state.previews),
                };
            }

            if (event.type === "NO_SPEECH" && channel) {
                return clearMatchingPartial(state, event);
            }

            return state;
        }
    }
}
