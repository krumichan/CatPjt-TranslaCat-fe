import { PARAGRAPH_WRITING_POLICY } from "@/types/language-learning/paragraphWriting";

export function paragraphDraftPrefix(owner: string, setId: number): string {
    return ["writing-paragraph-draft", owner, PARAGRAPH_WRITING_POLICY, setId]
        .map((part) => encodeURIComponent(String(part))).join(":") + ":";
}

export function paragraphDraftKey(owner: string, setId: number, itemId: number, revision: string): string {
    // 계정·정책·문항 revision이 달라지면 기존 답안을 새 본문에 자동으로 붙이지 않는다.
    return ["writing-paragraph-draft", owner, PARAGRAPH_WRITING_POLICY, setId, itemId, revision]
        .map((part) => encodeURIComponent(String(part))).join(":");
}

export function readParagraphDraft(storage: Pick<Storage, "getItem">, key: string): string {
    return storage.getItem(key) ?? "";
}

export function writeParagraphDraft(storage: Pick<Storage, "setItem" | "removeItem">, key: string, value: string): void {
    if (value.length > 0) storage.setItem(key, value);
    else storage.removeItem(key);
}

/** 지정 계정과 계획의 로컬 작문 초안을 이전 revision까지 제거한다. 제공된 저장소가 던지는 오류는 호출자에게 전달한다. */
export function removeParagraphPlanDrafts(storage: Pick<Storage, "key" | "length" | "removeItem">, owner: string, setId: number): void {
    // 교체 전 revision의 초안도 같은 계획의 명시적 삭제에 포함한다. 다른 계정·계획은 보존한다.
    const prefix = paragraphDraftPrefix(owner, setId);
    const keys: string[] = [];
    for (let index = 0; index < storage.length; index++) {
        const key = storage.key(index);
        if (key?.startsWith(prefix)) keys.push(key);
    }

    // 키를 모두 수집한 뒤 삭제한다. 순회 중 삭제하면 이동한 저장소 인덱스를 건너뛸 수 있다.
    keys.forEach((key) => storage.removeItem(key));
}
