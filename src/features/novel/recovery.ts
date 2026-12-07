import type { ReaderSnapshot, NovelLanguage, ReadingMode } from "@/types/novel/reader";
import { novelTranslation } from "@/features/novel/translationLanguage";

export function recoveryTargets(snapshot: ReaderSnapshot, selectedId?: string) {
    // 실제 대상의 최종 판정은 서버가 한다. FE는 아직 생성 중인 문장과 거절을 선발사하지 않는다.
    return snapshot.segments.filter(item => item.status === "FAILED" && !item.errorCode?.includes("REFUSAL")
        && (!selectedId || item.id === selectedId)).map(item => item.id);
}

export function completedRepair(snapshot: ReaderSnapshot, traceId: string, ids: string[]) {
    const repair = snapshot.recovery;
    return !!repair && repair.traceId === traceId && ids.length > 0 && ids.every(id => repair.committedIds.includes(id)
        && snapshot.segments.some(item => item.id === id && item.status === "SUCCEEDED" && !!novelTranslation(item, snapshot.targetLanguage)));
}

/** 선택 구간부터 연속으로 재생할 수 있는 문장과 이어서 기다릴지 여부를 반환한다.
 * 잘못된 선택·언어·재생할 수 없는 한 문장 요청은 오류를 던진다.
 */
export function continuousReadingPlan(
    snapshot: ReaderSnapshot,
    mode: ReadingMode,
    language: NovelLanguage,
    selectedId?: string
) {
    const index = mode === "all" ? 0 : snapshot.segments.findIndex(item => item.id === selectedId);
    if (index < 0) throw new Error("SEGMENT_NOT_FOUND");
    // 시작 위치를 확인한 뒤 읽을 부분만 자르고, 음성으로 읽을 내용이 없는 줄은 뺀다.
    const selected = (mode === "single" ? snapshot.segments.slice(index, index + 1) : snapshot.segments.slice(index)).filter(item => item.plainJa.trim());
    if (!selected.length) throw new Error("EMPTY_READING");
    // 현재 번역 언어의 첫 gap에서 기다리며 다른 언어의 준비된 문장을 사용하지 않는다.
    if (language !== "ja" && language !== (snapshot.targetLanguage ?? "ko")) throw new Error("INVALID_TRANSLATION_TARGET");
    // 중간에 미완성 번역이 있으면 앞 구간까지만 전달해, 뒤 문장을 건너뛰어 먼저 재생하지 않게 한다.
    const gap = language !== "ja" ? selected.findIndex(item => item.status !== "SUCCEEDED" || !novelTranslation(item, language)) : -1;
    if (gap >= 0 && mode === "single") throw new Error("TRANSLATION_NOT_READY");
    return { queue: gap < 0 ? selected : selected.slice(0, gap), awaitingMore: gap >= 0 };
}
