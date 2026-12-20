import assert from "node:assert/strict";
import test from "node:test";

import {
    DEFAULT_VOICE_SESSION_SETUP,
    hasVoiceTranslationPair,
    orderMeetingLanguages,
    toVoiceSessionCreateRequest,
} from "../../src/features/voice/session/voiceModePolicy.ts";

// 各処理モードをサーバーに送り、自動検出中に固定の入力言語を送らない。
test("Voice processing selection is independent of automatic input detection", () => {
    for (const processingMode of ["FREE", "LIVE", "LIVE_ENHANCED", "FINAL"]) {
        const request = toVoiceSessionCreateRequest({
            ...DEFAULT_VOICE_SESSION_SETUP,
            mode: "MEETING",
            processingMode,
        });

        assert.equal(request.mode, "MEETING");
        assert.equal(request.processingMode, processingMode);
        assert.equal(request.sourceLanguageMode, "AUTO");
        assert.deepEqual(request.manualSourceLanguages, {});
        assert.equal("meetingLanguages" in request, false);
    }
});

test("meeting language order selects the reverse target without forcing a source", () => {
    // 準備：主言語を韓国語から英語に変更しても日本語を逆方向の訳先に残す。
    const previous = ["ko", "ja", "en"];
    const meetingLanguages = orderMeetingLanguages(previous, "en");

    // 実行：マイク、タブ、会議で同じ選択を作成要求に変換する。
    const requests = ["MIC", "MEDIA", "MEETING"].map((mode) => toVoiceSessionCreateRequest({
        ...DEFAULT_VOICE_SESSION_SETUP,
        targetLanguage: "en",
        meetingLanguages,
        mode,
    }));

    // 検証：先頭の訳先と逆方向の優先順位を守り、元の選択を変更しない。
    assert.deepEqual(previous, ["ko", "ja", "en"]);
    for (const request of requests) {
        assert.equal(request.sourceLanguageMode, "AUTO");
        assert.deepEqual(request.meetingLanguages, ["en", "ja", "ko"]);
        assert.deepEqual(request.manualSourceLanguages, {});
    }
});

test("meeting languages require two distinct choices and never leak into manual input", () => {
    // 準備：自動検出の選択を残したまま入力を手動に切り替える。
    const selection = { ...DEFAULT_VOICE_SESSION_SETUP, meetingLanguages: ["ko", "ja"] };
    const manual = { ...selection, sourceLanguageMode: "MANUAL" };

    // 実行
    const request = toVoiceSessionCreateRequest(manual);
    const swapped = orderMeetingLanguages(selection.meetingLanguages, "ja");

    // 検証：一言語だけでの双方向開始は許可しない。通常の自動検出と手動指定は利用できる。
    assert.deepEqual(swapped, ["ja", "ko"]);
    assert.equal(hasVoiceTranslationPair(DEFAULT_VOICE_SESSION_SETUP), true);
    assert.equal(hasVoiceTranslationPair({ ...selection, meetingLanguages: ["ko"] }), false);
    assert.equal(hasVoiceTranslationPair({ ...selection, meetingLanguages: ["ko", "ko"] }), false);
    assert.equal(hasVoiceTranslationPair(selection), true);
    assert.equal(hasVoiceTranslationPair(manual), true);
    assert.equal("meetingLanguages" in request, false);
    assert.deepEqual(request.manualSourceLanguages, { SELF: "ja" });
});
