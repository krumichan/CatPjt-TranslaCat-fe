import { useEffect, useMemo, useState } from "react";

import { apiClient } from "@/lib/apiClient";
import { annotatedParts, readingBatches, splitReadings } from "./furigana";
import type { Line } from "./model";

/** 선택한 회차의 일본어만 분석한다. 게스트와 통신 장애 시에도 기존 자막과 재생을 유지한다. */
export function useListeningReadings(lines: Line[], session?: string) {
    const [loaded, setLoaded] = useState<{
        lines: Line[];
        session: string;
        readings: ReturnType<typeof splitReadings>;
    }>();

    useEffect(() => {
        if (!session) return;
        const controller = new AbortController();

        // 복습 설정과 별도로 현재 로그인 세션을 확인하고 대사 원문을 영구 저장하지 않는다.
        async function load(id: string) {
            const texts = lines.flatMap((line) => line.response ? [line.ja, line.response.ja] : [line.ja]);
            for (const batch of readingBatches(texts)) {
                const response = await apiClient("/text-readings/japanese", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ texts: batch.map((passage) => passage.text) }),
                    signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
                    cache: "no-store",
                }, id);
                if (!response.ok || controller.signal.aborted) return;

                // 회차 전환 중 늦게 도착한 결과가 다음 회차의 자막을 바꾸지 않게 한다.
                const data = await response.json();
                if (controller.signal.aborted) return;
                const readings = splitReadings(batch, data?.body);
                if (readings.size) {
                    setLoaded((previous) => {
                        if (previous?.lines !== lines || previous.session !== id) return { lines, session: id, readings };
                        return { lines, session: id, readings: new Map([...previous.readings, ...readings]) };
                    });
                }
            }
        }

        // 자막 분석 장애로 음원 재생을 중단하지 않는다.
        void load(session).catch(() => undefined);
        return () => controller.abort();
    }, [lines, session]);

    // 재생 위치 갱신과 무관하게 회차·세션·분석 결과가 바뀔 때만 다시 계산한다.
    const readings = loaded?.lines === lines && loaded.session === session ? loaded.readings : undefined;
    return useMemo(() => lines.map(({ ja, reading, response }) => ({
        main: annotatedParts(ja, reading, readings?.get(ja)),
        reply: response && annotatedParts(response.ja, "", readings?.get(response.ja)),
    })), [lines, readings]);
}
