export type RadioFormat = "home" | "podcast" | "listeningShorts";

/** 날짜형 쇼츠와 별도 제작한 장편을 구분하고, 기존 5편은 전체에 보존한다. */
export function radioFormat(id: string): RadioFormat {
    if (/^radio-podcast-(?:0[1-9]|[1-8]\d|90)$/.test(id)) return "podcast";
    return /^radio-\d{8}$/.test(id) ? "listeningShorts" : "home";
}

/** 분 경계에서 반올림으로 실제 길이를 넘기지 않는다. */
export function runningTime(milliseconds: number) {
    const seconds = Math.floor(milliseconds / 1000);
    return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}
