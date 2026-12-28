export const CAMERA_TRANSLATION_PATH = "/camera-translation";
export const WORDBOOK_PATH = "/wordbook";

export const CAMERA_LANGUAGE_PAIRS = [
    { sourceLanguage: "ja", targetLanguage: "ko" },
    { sourceLanguage: "ko", targetLanguage: "ja" },
    { sourceLanguage: "en", targetLanguage: "ko" },
] as const;

export type CameraLanguagePair = (typeof CAMERA_LANGUAGE_PAIRS)[number];
export type CameraImageSource = "CAMERA_CAPTURE" | "SCREENSHOT_PICKER" | "SCREENSHOT_SHARE";
/** 픽셀 좌표는 잘라낸 조각에서 원본으로 복원한 후에만 화면에 넘긴다. */
export type CameraSegment = {
    id: string;
    text: string;
    polygon?: number[][];
    writingMode?: string;
    confidence?: number | null;
    context?: string;
};

export type WordbookDraft = {
    sourceLanguage: string;
    targetLanguage: string;
    sourceText: string;
    targetText: string;
    context: string | null;
    sourceLabel: string | null;
};

export type WordbookEntry = WordbookDraft & { id: string; version: number; sourceKind?: string };
export type WordbookPage = { items: WordbookEntry[]; nextCursor: string | null };

/** BE가 받는 표현 개수와 유니코드 글자 수의 합을 검사한다. */
export function isCameraBatchValid(segments: readonly CameraSegment[]): boolean {
    if (segments.length < 1 || segments.length > 12) return false;
    const lengths = segments.map(({ text }) => [...text].length);
    return lengths.every((length) => length >= 1 && length <= 500)
        && lengths.reduce((total, length) => total + length, 0) <= 4_000;
}

/** 전체 인식 결과를 보존하면서 한 번에 서버에 보낼 수 있는 초기 선택을 만든다. */
export function initialCameraSelection(segments: readonly CameraSegment[]): string[] {
    const selected: CameraSegment[] = [];
    for (const segment of segments) {
        if (selected.length === 12) break;
        if (isCameraBatchValid([...selected, segment])) selected.push(segment);
    }
    return selected.map(({ id }) => id);
}
