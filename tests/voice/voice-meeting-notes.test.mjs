import assert from "node:assert/strict";
import test from "node:test";

import { INITIAL_VOICE_LIVE_STATE, voiceLiveReducer } from "../../src/features/voice/session/voiceLiveReducer.ts";
import { meetingOffset, unstoredMeetingSources } from "../../src/features/voice/session/voiceMeetingNotes.ts";

test("비저장 세션 요약은 확정 원문과 근거 시각만 사용한다", () => {
    // 준비: 같은 발화의 미리보기와 확정 이벤트를 서로 다른 문장으로 만든다.
    const common = { channel: "REMOTE", utteranceKey: "REMOTE-1", utteranceSequence: 1 };
    const dispatch = (state, event) => voiceLiveReducer(state, { type: "EVENT", event: { ...common, ...event } });
    let state = dispatch(INITIAL_VOICE_LIVE_STATE, {
        type: "TRANSCRIPT_PARTIAL", revision: 1, sourceText: "rejected preview",
    });
    assert.deepEqual(unstoredMeetingSources(state.segments), []);

    // 실행: 원문 확정 다음에 번역 실패가 와도 원문과 시작 시각을 유지한다.
    state = dispatch(state, {
        type: "TRANSCRIPT_FINAL", sourceText: "次回確認します。", startedAtOffsetMs: 64_321,
    });
    state = dispatch(state, { type: "VOICE_PIPELINE_FAILED", errorCode: "VOICE_AI_LANGUAGE_MISMATCH" });

    // 검증: 오디오·미리보기·기존 번역 대신 확정 원문과 불확실 여부만 보낸다.
    assert.deepEqual(unstoredMeetingSources(state.segments), [{
        channel: "REMOTE", offsetMs: 64_321, sourceText: "次回確認します。", uncertain: true,
    }]);
    assert.equal(meetingOffset(64_321), "1:04");
});
