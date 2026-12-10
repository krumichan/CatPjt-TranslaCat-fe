export type ReceiptRegionPoint = {
    x: number;
    y: number;
};

/**
 * 표시된 이미지 안의 포인터 좌표를 0~1 범위로 환산한다. 호출자는 폭과 높이가 있는 렌더링 영역을 전달한다.
 * 드래그가 이미지 밖에 있으면 해당 축의 가장자리에 고정한다.
 */
export function normalizedReceiptPoint(
    rect: Pick<DOMRect, "left" | "top" | "width" | "height">,
    clientX: number,
    clientY: number
): ReceiptRegionPoint {
    return {
        x: Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)),
        y: Math.max(0, Math.min(1, (clientY - rect.top) / rect.height)),
    };
}
