import type { Line } from "./engine";

/** 녹색 채널이 같은 붉은 경고문도 감지하고 작은 색 노이즈만 바뀐 프레임은 건너뛴다. */
export function changedPixels(previous: Uint8ClampedArray, pixels: Uint8ClampedArray) {
    if (previous.length !== pixels.length) return true;
    let count = 0;
    for (let index = 0; index < pixels.length; index += 4) {
        const diff = Math.max(
            Math.abs(previous[index] - pixels[index]),
            Math.abs(previous[index + 1] - pixels[index + 1]),
            Math.abs(previous[index + 2] - pixels[index + 2]),
        );
        if (diff > 64 || (diff > 18 && ++count > 3)) return true;
    }
    return false;
}

// 같은 위치에서 신뢰도가 떨어지며 한 글자만 달라진 경우에 한해 한 프레임 더 확인한다.
function uncertain(prior: Line, next: Line) {
    if (prior.language !== next.language || next.text.length < 2 || next.text.length !== prior.text.length) return false;
    if (Math.abs(next.x - prior.x) > prior.h || Math.abs(next.y - prior.y) > prior.h * 0.4) return false;
    if ((next.score ?? 1) >= 0.94 || (prior.score ?? 0) - (next.score ?? 1) < 0.045) return false;

    // 수량·진행도 변경은 신뢰도와 관계없이 즉시 반영한다.
    if (prior.text.replace(/\P{N}/gu, "") !== next.text.replace(/\P{N}/gu, "")) return false;
    const points = Array.from(prior.text);
    const current = Array.from(next.text);
    return current.length === points.length && current.filter((c, i) => c !== points[i]).length === 1;
}

/** 한 지정 영역의 동영상에서만 사용한다. 비어 있거나 불확실한 한 프레임은 다음 읽기까지 보류한다. */
export class CaptionStability {
    private previous: Line[] = [];
    private pending = false;

    /** 보류 중에는 픽셀 변화 감지를 건너뛰고 다음 프레임에서 결과를 확정한다. */
    get recheck() {
        return this.pending;
    }

    /** 새 대사·숫자는 지연시키지 않고 의심스러운 변화도 한 번까지만 보류한다. */
    accept(lines: Line[]) {
        if (!this.pending && this.previous.length) {
            const index = lines.findIndex((line, i) => this.previous[i]?.text !== line.text);
            const suspect = lines.length === this.previous.length && index >= 0 &&
                lines.every((line, i) => i === index || line.text === this.previous[i].text) &&
                uncertain(this.previous[index], lines[index]);
            if (lines.length === 0 || suspect) {
                this.pending = true;
                return false;
            }
        }

        this.pending = false;
        this.previous = lines;
        return true;
    }
}
