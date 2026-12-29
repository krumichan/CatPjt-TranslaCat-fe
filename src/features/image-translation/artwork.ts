import type { ImageSegment } from "./model";

// 既知の文字領域だけを対象にし、短い台詞と数字は長さだけで除外しない。
export function artRegions(image: HTMLImageElement, lines: ImageSegment[]) {
    const pageIsJapanese = lines.some(line => /[ぁ-ゖァ-ヺ]/u.test(line.sourceText));
    const tile = document.createElement("canvas");
    tile.width = tile.height = 32;
    const ctx = tile.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("SAMPLE_CANVAS");

    return lines.map(line => {
        if (line.polygon.length !== 4 || line.needsReview) return line;
        const xs = line.polygon.map(p => p[0]), ys = line.polygon.map(p => p[1]);
        const x = Math.min(...xs), y = Math.min(...ys);
        const w = Math.max(...xs) - x, h = Math.max(...ys) - y;
        if (!(w >= 1 && h >= 1 && x >= 0 && y >= 0 && x + w <= image.naturalWidth
            && y + h <= image.naturalHeight)) return line;

        // 白い吹き出しと黒地・模様の上の文字を分ける。紙面の薄い色は許容する。
        ctx.clearRect(0, 0, 32, 32);
        ctx.drawImage(image, x, y, w, h, 0, 0, 32, 32);
        const pixels = ctx.getImageData(0, 0, 32, 32).data;
        let light = 0;
        for (let i = 0; i < pixels.length; i += 4) {
            if (pixels[i + 3] === 255 && Math.min(pixels[i], pixels[i + 1], pixels[i + 2]) >= 156
                && pixels[i] + pixels[i + 1] + pixels[i + 2] >= 602) light++;
        }
        const source = line.sourceText.trim();
        const effect = /^[ァ-ヺー]{2,}[ッー]?[！!]*$/u.test(source)
            && (/[ッァィゥェォー]/u.test(source) || /(.{1,3})\1/u.test(source));
        const patterned = light < 1024 * 0.42;
        const dx = Math.abs(line.polygon[1][0] - line.polygon[0][0]);
        const dy = Math.abs(line.polygon[1][1] - line.polygon[0][1]);
        // 細長い縦書きのわずかな傾きは回転した効果音ではない。
        const rotated = Math.min(dx, dy) > Math.max(dx, dy) * 0.21 && light < 620;

        // 小さな背景ノイズは保留のみ。編集された行なら描画の対象に戻す。
        if (pageIsJapanese && patterned && !("edited" in line) && /^[A-Za-z0-9]$/u.test(source)
            && Math.max(w, h) < Math.min(image.naturalWidth, image.naturalHeight) * 0.045) {
            return { ...line, needsReview: true, preserveArtwork: true };
        }
        return { ...line, preserveArtwork: patterned || rotated || (effect && light < 580) };
    });
}
