type ImageStep = "ocr" | "reread" | "translate" | "compose";

/** 브라우저 성능 패널에 단계별 처리 시간 한 건만 남긴다. 문구·이미지·세션은 기록하거나 전송하지 않는다. */
export async function measureImageStep<T>(step: ImageStep, operation: () => Promise<T>): Promise<T> {
    const timer = globalThis.performance;
    if (!timer?.measure || !timer.clearMeasures) return operation();

    // 병렬 요청도 각자 시작한 시각부터 계산한다. 실패한 시간은 성공 측정에 포함하지 않는다.
    const start = timer.now();
    const result = await operation();
    const name = "translacat.image." + step;
    try {
        timer.clearMeasures(name);
        timer.measure(name, { start, end: timer.now() });
    } catch {
        // 오래된 WebView가 시각 옵션을 지원하지 않아도 정상 응답과 원래 취소 처리는 유지한다.
    }
    return result;
}
