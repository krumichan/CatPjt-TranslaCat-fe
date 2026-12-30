/** 원문은 그대로 유지하고 읽기 위치가 확실한 한자 묶음에만 발음을 붙인다. */
export type CaptionPart = { text: string; kana?: string };

const kanji = /[\p{Script=Han}々]+/gu;

// 공개판의 가타카나와 관리자판의 히라가나를 같은 길이로 비교한다.
function hiragana(text: string) {
    return text.replace(/[ァ-ヶ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60));
}

// 문장부호 사이의 가나를 양방향으로 대조해 반복되는 조사나 어미를 잘못 나누지 않는다.
function align(text: string, reading: string): CaptionPart[] {
    const plain = [{ text }];
    const groups = Array.from(text.matchAll(kanji));
    if (!groups.length || !/^[ぁ-ゖー]+$/u.test(reading)) return plain;

    // 첫 한자 앞과 마지막 한자 뒤의 가나는 원문 그대로 남긴다.
    const anchors = hiragana(text).split(kanji);
    if (!reading.startsWith(anchors[0]) || !reading.endsWith(anchors[groups.length])) return plain;
    const first = [0];
    const last = [0];
    first[groups.length] = last[groups.length] = reading.length - anchors[groups.length].length;

    // 각 한자 묶음에 최소 한 음을 남기며 중간 가나의 가능한 양 끝 위치를 구한다.
    for (let i = 1; i < groups.length; i++) {
        first[i] = reading.indexOf(anchors[i], first[i - 1] + anchors[i - 1].length + 1);
        if (first[i] < 0) return plain;
    }
    for (let i = groups.length - 1; i > 0; i--) {
        last[i] = reading.lastIndexOf(anchors[i], last[i + 1] - anchors[i].length - 1);
        if (last[i] < first[i]) return plain;
    }

    // 발음 경계가 여러 곳이면 그 구간만 원문으로 두고 앞뒤의 확실한 한자는 표시한다.
    const parts: CaptionPart[] = [];
    let cursor = 0;
    for (const [i, group] of groups.entries()) {
        const start = first[i] + anchors[i].length;
        if (start >= first[i + 1]) return plain;
        if (first[i] !== last[i] || first[i + 1] !== last[i + 1]) continue;

        if (cursor < group.index) parts.push({ text: text.slice(cursor, group.index) });
        parts.push({ text: group[0], kana: reading.slice(start, first[i + 1]) });
        cursor = group.index + group[0].length;
    }
    if (cursor < text.length) parts.push({ text: text.slice(cursor) });
    return parts;
}

// 녹음용 휴지 부호와 띄어쓰기만 무시한다. 숫자·영문·기타 기호의 불일치는 허용하지 않는다.
function pauseKey(text: string) {
    return text.replace(/[、。！？!?\s]+/gu, "。");
}

/** 한 줄의 일본어와 전체 읽기를 받는다. 발음이 명확하지 않은 구간은 원문을 유지한다. */
export function furigana(ja: string, reading?: string): CaptionPart[] {
    if (!reading || ja === reading) return [{ text: ja }];

    // 영문, 숫자, 공백과 문장부호가 발음에 섞이지 않도록 같은 경계에서만 나눈다.
    const separator = /([^\p{Script=Han}々ぁ-ゖァ-ヶー]+)/u;
    const original = ja.split(separator);
    let sounds = hiragana(reading).split(separator);

    // 원문에 없는 쉼표가 녹음 중간에 들어간 경우, 가나 사이의 쉼표만 제거해 다시 대조한다.
    if (original.length !== sounds.length) {
        sounds = hiragana(reading).replace(/([ぁ-ゖー])、(?=[ぁ-ゖー])/gu, "$1").split(separator);
    }
    if (original.length !== sounds.length
        || original.some((s, i) => i % 2 && pauseKey(s) !== pauseKey(sounds[i]))) {
        return [{ text: ja }];
    }
    return original.flatMap((s, i) => s ? align(s, sounds[i]) : []);
}

type Reading = { startOffset: number; surface: string; reading: string };

// 공개판에서 ‘がが’와 ‘くやく’처럼 발음 경계가 모호한 어휘를 Sudachi 분절과 녹음에 맞춰 보완한다.
// 단어만으로 발음을 확정하지 않고 문장 전체의 읽기가 일치하는 경우에만 쓴다.
const recordedWords = new Map([
    ["私", "わたし"], ["画面", "がめん"], ["行", "い"], ["約束", "やくそく"],
]);

// 건너뛴 한자 중 사전에 있는 것만 복원하고 원래 자막의 문자와 순서를 유지한다.
function fillRecordedParts(parts: CaptionPart[], reading: string): CaptionPart[] {
    const completed = parts.flatMap((part) => {
        if (part.kana) return [part];
        return part.text.split(/([\p{Script=Han}々]+)/u).filter(Boolean).map((text) => {
            const kana = recordedWords.get(text);
            return kana ? { text, kana } : { text };
        });
    });
    const spoken = completed.map((part: CaptionPart) => part.kana ?? part.text).join("");
    return pauseKey(hiragana(spoken)) === pauseKey(hiragana(reading)) ? completed : parts;
}

/** Sudachi의 UTF-16 위치와 원문이 일치할 때만 한자 위에 읽기를 붙인다. */
export function annotatedParts(ja: string, recorded: string, tokens?: Reading[]): CaptionPart[] {
    const initial = furigana(ja, recorded);
    const fallback = recorded && initial.some((part) => !part.kana && /[\p{Script=Han}々]/u.test(part.text))
        ? fillRecordedParts(initial, recorded) : initial;
    if (!Array.isArray(tokens) || !tokens.length) return fallback;

    // 원문에서 생략된 가나와 기호는 그대로 복원하고, 활용 어미는 루비 밖에 둔다.
    let cursor = 0;
    const parts: CaptionPart[] = [];
    for (const token of tokens) {
        if (!token || !Number.isInteger(token.startOffset) || token.startOffset < cursor
            || typeof token.surface !== "string" || !/[\p{Script=Han}々]/u.test(token.surface)
            || typeof token.reading !== "string" || !/^[ぁ-ゖァ-ヶー]+$/u.test(token.reading)
            || !ja.startsWith(token.surface, token.startOffset)) return fallback;

        if (cursor < token.startOffset) parts.push({ text: ja.slice(cursor, token.startOffset) });
        parts.push(...furigana(token.surface, token.reading));
        cursor = token.startOffset + token.surface.length;
    }
    if (cursor < ja.length) parts.push({ text: ja.slice(cursor) });

    // 한자에 여러 독음이 있으면 실제 녹음에서 검수한 읽기를 우선한다.
    const spoken = hiragana(parts.map((part) => part.kana ?? part.text).join(""));
    if (recorded && pauseKey(spoken) !== pauseKey(hiragana(recorded)) && fallback.some((part) => part.kana)) return fallback;
    return parts;
}

type Passage = { text: string; lines: { ja: string; offset: number }[] };

/** 한 회차의 중복 대사를 제거하고 Core의 12개·개별 3,000자·전체 8,000자 제한 안에서 묶는다. */
export function readingBatches(lines: string[]): Passage[][] {
    const batches: Passage[][] = [];
    let batch: Passage[] = [];
    let total = 0;
    for (const ja of new Set(lines)) {
        if (!/[\p{Script=Han}々]/u.test(ja) || ja.length > 3000) continue;

        // 대사 사이 줄바꿈도 UTF-16 길이에 포함한다. 보통 장편 한 편을 한 요청에 담는다.
        if (total + ja.length + 1 > 8000 || batch.length === 12) {
            batches.push(batch);
            batch = [];
            total = 0;
        }
        let passage = batch[batch.length - 1];
        if (!passage || passage.text.length + ja.length + 1 > 1000) {
            passage = { text: "", lines: [] };
            batch.push(passage);
        }
        if (passage.text) {
            passage.text += "\n";
            total++;
        }
        passage.lines.push({ ja, offset: passage.text.length });
        passage.text += ja;
        total += ja.length;
    }
    if (batch.length) batches.push(batch);
    return batches;
}

/** 문단별 응답을 원래 대사 위치로 되돌린다. 잘못된 위치나 문장 경계를 넘는 응답은 사용하지 않는다. */
export function splitReadings(batch: Passage[], body: unknown): Map<string, Reading[]> {
    const result = new Map<string, Reading[]>();
    if (!Array.isArray(body) || body.length !== batch.length) return result;

    for (const [index, passage] of batch.entries()) {
        const tokens: Reading[] = body[index];
        if (!Array.isArray(tokens)) continue;

        // 정렬된 응답을 한 번만 순회한다. 문단을 전부 대조한 후에만 결과를 반영한다.
        let line = 0;
        let end = 0;
        const rows = passage.lines.map((): Reading[] => []);
        const valid = tokens.every((token) => {
            if (!token || !Number.isInteger(token.startOffset) || token.startOffset < end
                || typeof token.surface !== "string" || !token.surface) return false;

            while (line + 1 < rows.length && passage.lines[line + 1].offset <= token.startOffset) line++;
            const { ja, offset } = passage.lines[line];
            const startOffset = token.startOffset - offset;
            if (!ja.startsWith(token.surface, startOffset)) return false;
            rows[line].push({ ...token, startOffset });
            end = token.startOffset + token.surface.length;
            return true;
        });
        if (valid) passage.lines.forEach(({ ja }, i) => result.set(ja, rows[i]));
    }
    return result;
}
