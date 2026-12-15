import type { CatalogSnapshot, CatalogSelector } from "@/types/novel/catalog";
import { ROUTES, to } from "@/constants/routes";

export const catalogSelectorKey = (selector: CatalogSelector) => JSON.stringify([selector.kind, selector.period ?? "", selector.genreId ?? "", selector.keyword ?? "", selector.page, selector.language]);

export function catalogWorkPath(platform: string, workId: string, isShortStory: boolean): string {
    // 카쿠요무 단편도 고유한 회차 ID를 목차에서 받아야 한다. 작품 ID를 회차 번호로 만들지 않는다.
    const directShort = isShortStory && ["syosetu", "syosyetu"].includes(platform.toLowerCase());
    return directShort ? to(ROUTES.EPISODE_VIEWER, platform, workId, "0") : to(ROUTES.NOVEL_DETAIL, platform, workId);
}

const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const integer = (value: unknown) => Number.isSafeInteger(value) && Number(value) >= 0;
const id = (value: unknown): value is string => typeof value === "string" && /^[a-zA-Z0-9_-]{1,160}$/.test(value);
const unit = (value: unknown) => record(value) && typeof value.rawJa === "string" && typeof value.ja === "string"
    && (value.ko === null || typeof value.ko === "string")
    && (value.translatedText === undefined || value.translatedText === null || typeof value.translatedText === "string")
    && (value.targetLanguage === undefined || value.targetLanguage === "ja"
        || value.targetLanguage === "ko" || value.targetLanguage === "en")
    && [value.rawJa, value.ja, value.ko ?? "", value.translatedText ?? ""].every(text => String(text).length <= 100_000);

/** 서버가 보낸 소설 목록 스냅샷의 범위, 항목, 언어와 완료 수를 확인한다.
 * 중복·역순·잘못된 언어 또는 목록과 집계의 불일치는 오류로 전달하며 검사를 통과한 서버 값을 반환한다.
 */
export function parseCatalog(value: unknown): CatalogSnapshot {
    // 서버가 확보한 현재 페이지와 완료 이벤트만 받는다. 배열 인덱스로 rank/ID를 만들지 않는다.
    if (
        !record(value) || !id(value.snapshotId) || !integer(value.eventSequence) ||
        !integer(value.total) || Number(value.total) > 100 ||
        !integer(value.ready) || !integer(value.failed) ||
        !["RUNNING", "PARTIAL", "SUCCEEDED", "CANCELLED"].includes(String(value.state)) ||
        !record(value.selector) || !["RANKING", "SEARCH"].includes(String(value.selector.kind)) ||
        !["ja", "ko", "en"].includes(String(value.selector.language)) ||
        !integer(value.selector.page) || Number(value.selector.page) < 1 ||
        !Array.isArray(value.items) || value.items.length > Number(value.total)
    ) throw new Error("INVALID_CATALOG_CONTRACT");
    // 유효한 스냅샷 범위를 확인한 다음 각 항목의 식별자와 도착 번호를 누적해 중복과 역순을 잡는다.
    const ids = new Set();
    const works = new Set();
    let lastArrival = -1;
    let ready = 0;
    let failed = 0;
    for (const item of value.items) {
        if (!record(item) || !id(item.itemId) || !id(item.identifier) || ids.has(item.itemId) || works.has(item.identifier)
            || !(item.rank === null || integer(item.rank)) || !integer(item.sourcePosition)
            || !integer(item.arrivalSequence) || Number(item.arrivalSequence) <= lastArrival
            || !["READY", "FAILED", "PENDING", "RUNNING"].includes(String(item.status)) || !unit(item.title) || !unit(item.author)
            || !unit(item.synopsis) || !unit(item.statusText) || typeof item.isShortStory !== "boolean" || typeof item.cached !== "boolean"
            || !(item.errorCode === null || typeof item.errorCode === "string")) throw new Error("INVALID_CATALOG_ITEM");
        // 원문 전용 카드도 서버가 필드마다 ja를 명시한다. 다른 언어의 캐시는 표시하지 않는다.
        const language = value.selector.language;
        for (const field of [item.title, item.author, item.synopsis, item.statusText]) {
            if (!record(field) || (field.targetLanguage !== undefined && field.targetLanguage !== language)
                || (language === "en" && (field.targetLanguage !== "en" || field.ko !== null))
                || (language === "ja" && (field.ko !== null || field.translatedText != null))) {
                throw new Error("INVALID_TRANSLATION_TARGET");
            }
        }
        ids.add(item.itemId);
        works.add(item.identifier);
        lastArrival = Number(item.arrivalSequence);
        if (item.status === "READY") ready++;
        if (item.status === "FAILED") failed++;
    }

    // 확인된 상태 수를 서버 집계와 대조하고, 완료 상태라면 전체 항목이 준비됐는지 확인한다.
    if (ready !== value.ready || failed !== value.failed || (value.state === "SUCCEEDED" && ready !== value.total)) throw new Error("INVALID_CATALOG_COUNTS");
    return value as unknown as CatalogSnapshot;
}

/** 새 이벤트가 동일한 스냅샷의 연속 갱신인지 확인한다.
 * 기존 카드의 식별자·위치와 완료 데이터는 유지해야 하며, 맞지 않으면 화면 변경 없이 false를 반환한다.
 */
export function acceptCatalog(previous: CatalogSnapshot, next: CatalogSnapshot) {
    // 한 snapshot의 기존 카드는 위치/원본순위가 고정된다. 실패 카드의 상태 갱신만 같은 자리에 반영한다.
    return previous.snapshotId === next.snapshotId &&
        next.eventSequence >= previous.eventSequence &&
        catalogSelectorKey(previous.selector) === catalogSelectorKey(next.selector) &&
        previous.total === next.total &&
        previous.items.every((item, index) => {
            const candidate = next.items[index];
            return !!candidate && candidate.itemId === item.itemId && candidate.identifier === item.identifier
                && candidate.rank === item.rank && candidate.sourcePosition === item.sourcePosition && candidate.arrivalSequence === item.arrivalSequence
                && (item.status !== "READY" || (candidate.status === "READY" && ["title", "author", "synopsis", "statusText"].every(key =>
                    JSON.stringify(item[key as "title"]) === JSON.stringify(candidate[key as "title"]))));
        });
}

export function orderedCatalogItems(snapshot: CatalogSnapshot, sort: "arrival" | "source") {
    return sort === "arrival" ? snapshot.items : [...snapshot.items].sort((a, b) => a.sourcePosition - b.sourcePosition);
}
