import { useEffect, useRef, useState } from "react";
import type { ReceiptQueueItem } from "@/types/accountBookReceiptReview";

/** 영수증 대기열의 개수·진행 상태와 선택 중인 원본 이미지를 반환한다. 좁은 화면에서는 작성 입력을 가리지 않게 분석 패널을 한 차례 접는다. */
export function useReceiptAnalysisPanel(receiptQueue: ReceiptQueueItem[]) {
    const [expanded, setExpanded] = useState(true);
    const [regionSourceId, setRegionSourceId] = useState<string | null>(null);
    const autoCollapsed = useRef(false);
    const userExpanded = useRef(false);
    const receiptCount = receiptQueue.reduce((sum, item) => sum + item.receiptCount, 0);
    const progressCount = receiptQueue.filter((item) => ["queued", "analyzing"].includes(item.status)).length;
    const failureCount = receiptQueue.filter((item) => item.status === "failure").length;

    // 첫 영수증이 들어온 경우에만 자동 접기를 고려한다. 사용자가 직접 펼쳤거나 입력 중이면 기존 화면 상태를 유지한다.
    useEffect(
        () => {
            if (
                !receiptCount
                || autoCollapsed.current
                || userExpanded.current
                || typeof window === "undefined"
                || !window.matchMedia("(max-width: 767px)").matches
            )
                return;
            const active = document.activeElement;
            if (active instanceof HTMLInputElement || active instanceof HTMLSelectElement || active instanceof HTMLTextAreaElement)
                return;
            autoCollapsed.current = true;
            const timeoutId = window.setTimeout(() => setExpanded(false), 0);
            return () => window.clearTimeout(timeoutId);
        },
        [receiptCount]
    );

    // 사용자가 다시 펼치면 뒤이은 대기열 변경도 그 선택을 따라야 하므로 자동 접기보다 우선하도록 표시한다.
    const toggle = () => {
        setExpanded((current) => {
            if (!current)
                userExpanded.current = true;
            return !current;
        });
    };

    const regionSource = receiptQueue.find((item) => item.sourceImageId === regionSourceId) ?? null;
    const closeRegionPicker = () => setRegionSourceId(null);

    return {
        expanded,
        receiptCount,
        progressCount,
        failureCount,
        toggle,
        regionSource,
        setRegionSourceId,
        closeRegionPicker,
    };
}
