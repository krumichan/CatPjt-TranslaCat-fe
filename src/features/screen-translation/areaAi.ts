import { phraseKey, splitText, type Phrase, type Translation } from "./engine";
import { translationTarget, type Language, type TargetLanguage } from "./model";

export type Usage = {
    enabled: boolean;
    unlimited?: boolean;
    month: string;
    characterLimit: number;
    used: number;
    reserved: number;
    remaining: number;
    requestLimit: number;
    attempts: number;
    resetsAt: string;
};

type Entry = { key: string; ids: string[] };
export type Batch = {
    entries: Entry[];
    characters: number;
    request: {
        requestId: string;
        sourceLanguage: Language;
        targetLanguage: Language;
        segments: { id: string; text: string }[];
    };
};

export type AreaResponse = {
    requestId: string;
    segments: { id: string; status: "TRANSLATED" | "FAILED"; translatedText: string | null }[];
    usage: Usage;
};

/** 지정 영역의 새 문구만 같은 방향으로 묶는다. 원문 외의 OCR 정보와 화면 문맥은 직렬화하지 않는다. */
export function nextBatch(
    focus: Phrase[],
    target: TargetLanguage,
    answers: ReadonlyMap<string, Translation>,
    remaining: number,
): Batch | null {
    const entries: Entry[] = [];
    const segments: Batch["request"]["segments"] = [];
    const seen = new Set<string>();
    let source: Language | undefined;
    let characters = 0;

    // 한 문구의 모든 조각을 같은 요청에 포함한다. 한도에 걸린 문구를 몰래 잘라 보내지 않는다.
    for (const item of focus) {
        // 사용자 정의 영역에서는 명시적으로 AI에 배정된 문장만 허용한다.
        if (item.rule && item.rule.mode !== "ai") continue;
        if (item.zone !== "focus" || !translationTarget(item.language, target) || !item.text.trim()) continue;
        const key = phraseKey(item);
        if (answers.has(key) || seen.has(key) || (source && source !== item.language)) continue;
        const count = Array.from(item.text).length;
        const parts = splitText(item.text, 500).filter(part => part.trim());
        if (parts.length > 12 || count > 4000) throw Error("aiLong");
        if (characters + count > remaining) {
            if (!entries.length) throw Error("aiLimit");
            break;
        }
        if (segments.length + parts.length > 12 || characters + count > 4000) break;

        // 요청마다 새 단순 ID를 부여해 다른 영역의 원문이나 캐시 키가 전송되지 않게 한다.
        source = item.language;
        seen.add(key);
        const ids = parts.map(text => {
            const id = String(segments.length + 1);
            segments.push({ id, text });
            return id;
        });
        entries.push({ key, ids });
        characters += count;
    }

    if (!source) return null;
    const targetLanguage = source === "ko" ? "ja" : "ko";
    return {
        entries, characters,
        request: { requestId: crypto.randomUUID(), sourceLanguage: source, targetLanguage, segments },
    };
}

/** 응답이 같은 요청과 표현에 속하는지 확인하고 온전한 문구만 원래 순서로 조립한다. */
export function matchedAnswers(batch: Batch, result: AreaResponse) {
    if (batch.request.requestId !== result.requestId || !Array.isArray(result.segments)) throw Error("aiError");
    const rows = new Map<string, string>();
    for (const { id } of batch.request.segments) {
        const matches = result.segments.filter(item => item.id === id);
        const line = matches[0];
        if (matches.length === 1 && line.status === "TRANSLATED" && line.translatedText?.trim()) {
            rows.set(id, line.translatedText);
        }
    }

    const answers = new Map<string, string>();
    for (const { key, ids } of batch.entries) {
        if (!ids.every(id => rows.has(id))) continue;
        answers.set(key, ids.map(id => rows.get(id)).join(batch.request.targetLanguage === "ja" ? "" : " "));
    }
    return answers;
}
