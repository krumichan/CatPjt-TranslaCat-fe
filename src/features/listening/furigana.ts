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

/** 한 줄의 일본어와 전체 읽기를 받는다. 대응하지 않는 구분 기호나 누락된 읽기는 추측하지 않는다. */
export function furigana(ja: string, reading?: string): CaptionPart[] {
    if (!reading || ja === reading) return [{ text: ja }];

    // 영문, 숫자, 공백과 문장부호가 발음에 섞이지 않도록 같은 경계에서만 나눈다.
    const separator = /([^\p{Script=Han}々ぁ-ゖァ-ヶー]+)/u;
    const original = ja.split(separator);
    const sounds = hiragana(reading).split(separator);
    if (original.length !== sounds.length || original.some((s, i) => i % 2 && s !== sounds[i])) {
        return [{ text: ja }];
    }
    return original.flatMap((s, i) => s ? align(s, sounds[i]) : []);
}
