import type { LevelTestHistoryItemDetail, LevelTestOption } from "@/types/language-learning/level";

function optionText(options: LevelTestOption[], key: string): string {
    const option = options.find((value) => value.key === key);
    return option ? `${option.key}. ${option.text}` : key;
}

function optionSequence(options: LevelTestOption[], keys: string[]): string {
    return keys.map((key) => optionText(options, key)).join(" → ");
}

/** 履歴の回答を表示文字列にする。記述、並べ替え、単一選択の順に確認し、表示できる回答がなければ null。 */
export function userAnswerText(item: LevelTestHistoryItemDetail): string | null {
    if (item.textAnswer) return item.textAnswer;

    if (item.selectedOptionKeys.length > 0) {
        return optionSequence(item.options, item.selectedOptionKeys);
    }
    if (item.selectedOptionKey) {
        return optionText(item.options, item.selectedOptionKey);
    }
    return null;
}

/** 正答の順序または単一選択から表示文字列を返す。公開できる正答データがなければ null。 */
export function correctAnswerText(item: LevelTestHistoryItemDetail): string | null {
    if (item.correctOrder.length > 0) {
        return optionSequence(item.options, item.correctOrder);
    }
    if (item.correctOptionKey) {
        return optionText(item.options, item.correctOptionKey);
    }
    return null;
}
