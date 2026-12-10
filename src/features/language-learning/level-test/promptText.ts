const HTML_LIKE_TAG_PATTERN = /<\/?[A-Za-z][^>]*>/g;

export function stripPromptMarkup(text: string): string {
    return text.replace(HTML_LIKE_TAG_PATTERN, "");
}

/** 表示用本文からマークアップを除き、最初に一致した強調箇所を分割して返す。一致がなければ target は null。 */
export function splitPromptEmphasis(text: string, emphasisText: string) {
    const plainText = stripPromptMarkup(text);
    const target = emphasisText.trim();

    // マークアップ除去後に位置を求め、表示する文字列のオフセットと一致させる。
    const index = target ? plainText.indexOf(target) : -1;
    if (index < 0) return { before: plainText, target: null, after: "" };
    return { before: plainText.slice(0, index), target, after: plainText.slice(index + target.length) };
}
