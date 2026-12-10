import type { ListeningTaskType } from "@/types/language-learning/listening";

/** 選択したリスニング課題が作成リクエストで使える組み合わせか判定する。空・重複および単独不可の組み合わせは false。 */
export function isValidListeningTaskSelection(tasks: ListeningTaskType[]): boolean {
    const unique = new Set(tasks);
    if (unique.size !== tasks.length || unique.size === 0) return false;

    // 読解・要約は単独のときだけ許可し、他の課題の組み合わせより先に判定する。
    if (unique.size === 1 && (unique.has("COMPREHENSION") || unique.has("SUMMARY"))) return true;
    if (unique.has("COMPREHENSION") || unique.has("SUMMARY")) return false;

    // 残りは書き取りか復唱を含む必要がある。通訳は補助課題としてのみ扱う。
    if (unique.has("INTERPRETATION") && unique.size === 1) return false;
    return unique.has("DICTATION") || unique.has("REPEAT_AFTER_AUDIO");
}
