import assert from "node:assert/strict";
import test from "node:test";
import { legacyVoiceCatalog, narrationVoice, novelVoice, parseVoiceCatalog } from "../../src/features/novel/translationLanguage.ts";

// 목록 기능이 꺼져 있거나 서버에 연결되지 않아도 이전 버전의 설정과 선택지를 유지한다.
test("offline voice choices retain the deployed defaults", () => {
    // 실행
    const choices = legacyVoiceCatalog.voices.map(item => item.id);

    // 검증
    assert.deepEqual(choices, ["marin", "qwen-prepared-01", "qwen-prepared-02"]);
    assert.equal(novelVoice("cedar"), "marin");
    assert.equal(novelVoice(null), "marin");
});

// 서버가 기존 별칭과 기본값을 바꾸면 저장값과 요청 언어 모두 같은 버전을 따른다.
test("voice restoration follows the service catalog and validates fallback and aliases", () => {
    // 준비
    const raw = {
        defaultVoice: "cedar",
        voices: [
            { id: "cedar", languages: ["ja", "en", "ko"] },
            { id: "qwen-prepared-02", languages: ["ja"] },
            { id: "future-player-only", languages: ["en"] },
        ],
        aliases: { "fish-audio-01": "qwen-prepared-02" },
    };

    // 실행
    const catalog = parseVoiceCatalog(raw);
    const selected = novelVoice("fish-audio-01", catalog);

    // 검증
    assert.equal(catalog.voices.length, 2);
    assert.equal(selected, "qwen-prepared-02");
    assert.equal(narrationVoice(selected, "ko", catalog), "cedar");
    assert.equal(novelVoice("marin", catalog), "cedar");
    assert.throws(() => parseVoiceCatalog({ ...raw, defaultVoice: selected }));
    assert.throws(() => parseVoiceCatalog({ ...raw, aliases: { "fish-audio-01": "marin" } }));
    assert.throws(() => parseVoiceCatalog({ ...raw, voices: [...raw.voices, raw.voices[0]] }));
});

test("both saved Fish voice preferences select their matching Qwen original voice", () => {
    // 같은 음색을 유지하고 일본어 원문만 Qwen으로 요청한다.
    for (const id of ["01", "02"]) {
        const expected = `qwen-prepared-${id}`;
        const voice = novelVoice(`fish-audio-${id}`);
        assert.equal(voice, expected);
        assert.equal(novelVoice(expected), expected);
        assert.equal(narrationVoice(voice, "ja"), expected);
        assert.equal(narrationVoice(voice, "ko"), "marin");
    }
});
