import type { NovelSegment } from "@/types/novel/reader";
import type { WordbookDraft } from "@/features/camera-translation/model";

export type PickedText = { segment: NovelSegment; start: number; end?: number };
export type Explanation = {
    surface: string; lemma: string; reading: string; start: number; end: number;
    meaning: string; grammar: string; example: string; translation: string;
};

/** 루비 읽기를 제외하고 화면의 선택 경계를 원문 UTF-16 위치로 바꾼다. */
function position(root: HTMLElement, node: Node, offset: number, end = false): number | null {
    if (!root.contains(node)) return null;
    const parent = node instanceof Element ? node : node.parentElement;
    const rt = parent?.closest("rt");

    // 후리가나를 직접 누르면 같은 ruby의 첫 글자로 돌린다.
    const range = document.createRange();
    range.selectNodeContents(root);
    if (rt?.parentElement && end) range.setEndAfter(rt.parentElement);
    else if (rt?.parentElement) range.setEndBefore(rt.parentElement);
    else range.setEnd(node, offset);
    const fragment = range.cloneContents();
    fragment.querySelectorAll("rt, rp").forEach(element => element.remove());
    return fragment.textContent?.length ?? 0;
}

/** 원문 한 문장 안에서 선택한 구문만 반환한다. 역방향 드래그도 DOM 순서로 정렬한다. */
export function phrase(root: HTMLElement, segment: NovelSegment): PickedText | null {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || selection.rangeCount !== 1) return null;
    const range = selection.getRangeAt(0);
    const first = position(root, range.startContainer, range.startOffset);
    const last = position(root, range.endContainer, range.endOffset, true);
    if (first === null || last === null) return null;

    const raw = segment.plainJa.slice(first, last);
    const text = raw.trim();
    if (!text) return null;
    const start = first + raw.length - raw.trimStart().length;
    return { segment, start, end: start + text.length };
}

/** 글자의 오른쪽 절반을 누른 경우에도 다음 글자 대신 실제 포인터 아래 글자를 찾는다. */
export function point(root: HTMLElement, segment: NovelSegment, x: number, y: number): PickedText | null {
    const doc = document as Document & {
        caretPositionFromPoint?(x: number, y: number): { offsetNode: Node; offset: number } | null;
        caretRangeFromPoint?(x: number, y: number): Range | null;
    };
    const spot = doc.caretPositionFromPoint?.(x, y);
    const fallback = spot ? null : doc.caretRangeFromPoint?.(x, y);
    const node = spot?.offsetNode ?? fallback?.startContainer;
    const offset = spot?.offset ?? fallback?.startOffset;
    if (!node || offset === undefined || !root.contains(node)) return null;

    // 브라우저가 주는 커서의 앞뒤를 검사하고 공백 영역 클릭은 무시한다.
    const ruby = document.elementFromPoint(x, y)?.closest("rt");
    if (ruby && root.contains(ruby)) {
        const start = position(root, ruby, 0);
        return start === null ? null : { segment, start };
    }
    if (node.nodeType !== Node.TEXT_NODE) return null;
    const text = node.textContent ?? "";
    for (let i of [offset, offset - 1]) {
        if (i < 0 || i >= text.length) continue;
        if (i && /[\uDC00-\uDFFF]/.test(text[i])) i--;
        const range = document.createRange();
        range.setStart(node, i);
        range.setEnd(node, i + ((text.codePointAt(i) ?? 0) > 0xffff ? 2 : 1));
        const box = range.getBoundingClientRect();
        if (x < box.left || x > box.right || y < box.top || y > box.bottom) continue;
        const start = position(root, node, i);
        if (start !== null && /[\p{L}\p{N}]/u.test(String.fromCodePoint(segment.plainJa.codePointAt(start) ?? 0))) {
            return { segment, start };
        }
    }
    return null;
}

/** 늦은 응답이나 원문 범위가 다른 결과를 저장하지 않는다. */
export function verified(value: Explanation, pick: PickedText): Explanation {
    const { start, end, surface } = value;
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end > pick.segment.plainJa.length
        || start > pick.start || end <= pick.start || surface !== pick.segment.plainJa.slice(start, end)
        || (pick.end !== undefined && (start !== pick.start || end !== pick.end))
        || typeof value.reading !== "string"
        || ![value.lemma, value.meaning, value.grammar, value.example, value.translation]
            .every(field => typeof field === "string" && field.trim())) throw new Error("INVALID_EXPRESSION");

    // 원작자와 Dict Reg.에서 정한 읽기가 있으면 해당 구간을 우선한다.
    let cursor = start;
    let reading = "";
    for (const token of pick.segment.rubyTokens ?? []) {
        if (token.startOffset < start || token.endOffset > end) continue;
        reading += surface.slice(cursor - start, token.startOffset - start) + token.reading;
        cursor = token.endOffset;
    }
    reading += surface.slice(cursor - start);
    return cursor > start && !/\p{Script=Han}/u.test(reading) ? { ...value, reading } : value;
}

/** 소설 원문과 출처를 단어장 필드 한도에 맞추되 선택한 표현의 주변을 보존한다. */
export function draft(entry: Explanation, line: string, target: string, label: string): WordbookDraft {
    const offset = Array.from(line.slice(0, entry.start)).length;
    const chars = Array.from(line);
    const first = Math.max(0, Math.min(offset - 140, chars.length - 500));
    const form = [entry.surface === entry.lemma ? "" : entry.surface, entry.reading].filter(Boolean).join(" · ");
    const detail = form ? entry.meaning + " (" + form + ")" : entry.meaning;
    return {
        sourceLanguage: "ja", targetLanguage: target, sourceText: entry.lemma,
        targetText: Array.from(detail).length <= 500 ? detail : entry.meaning,
        context: chars.slice(first, first + 500).join(""), sourceLabel: Array.from(label).slice(0, 80).join("")
    };
}
