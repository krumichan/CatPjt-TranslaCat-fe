import { useRef, useState, type PointerEvent } from "react";
import { normalizedReceiptPoint, type ReceiptRegionPoint } from "@/utils/account-book/receiptRegion";

/** 이미지 드래그를 0–1 좌표의 사각형으로 제공한다. 방향과 관계없이 모서리를 정렬하고 양쪽 길이가 0.03 이상일 때 유효하다. */
export function useReceiptSourceRegionPicker() {
    const [start, setStart] = useState<ReceiptRegionPoint | null>(null);
    const [end, setEnd] = useState<ReceiptRegionPoint | null>(null);
    const imageBox = useRef<HTMLDivElement | null>(null);
    // 드래그 방향을 없애 서버가 기대하는 왼쪽 위·오른쪽 아래 순서로 모서리를 만든 후 최소 크기를 확인한다.
    const region = start && end ? [
        Math.min(start.x, end.x),
        Math.min(start.y, end.y),
        Math.max(start.x, end.x),
        Math.max(start.y, end.y),
    ] : null;
    const valid = Boolean(region && region[2] - region[0] >= 0.03 && region[3] - region[1] >= 0.03);

    // 시작 지점을 이미지 좌표로 변환하고 포인터를 캡처해 이미지 밖에서도 드래그가 이어지게 한다.
    const begin = (event: PointerEvent<HTMLDivElement>) => {
        const point = normalizedReceiptPoint(event.currentTarget.getBoundingClientRect(), event.clientX, event.clientY);
        event.currentTarget.setPointerCapture(event.pointerId);
        setStart(point);
        setEnd(point);
    };

    // 시작점을 잡은 뒤에만 현재 위치를 갱신한다. 시작점이 없으면 사각형은 계산하지 않는다.
    const move = (event: PointerEvent<HTMLDivElement>) => {
        if (!start)
            return;
        setEnd(normalizedReceiptPoint(event.currentTarget.getBoundingClientRect(), event.clientX, event.clientY));
    };

    const selectFullImage = () => {
        setStart({ x: 0, y: 0 });
        setEnd({ x: 1, y: 1 });
    };

    return {
        imageBox,
        region,
        valid,
        begin,
        move,
        selectFullImage
    };
}
