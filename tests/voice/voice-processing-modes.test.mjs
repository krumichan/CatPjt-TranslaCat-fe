import assert from "node:assert/strict";
import test from "node:test";

import {
    DEFAULT_VOICE_SESSION_SETUP,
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
    }
});
