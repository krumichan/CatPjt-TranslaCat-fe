type Bounds = { left: number; right: number; top: number; bottom: number };

/**
 * 영수증 행의 앵커와 표시 경계를 받아 메뉴의 배치 방향, 위쪽 좌표와 왼쪽 좌표를 반환한다.
 * 아래 공간이 부족하고 위쪽이 더 넓을 때 위에 배치하며 좌표는 주어진 경계로 제한한다.
 */
export function positionReceiptActionMenu(
    anchor: Bounds,
    menu: { width: number; height: number },
    bounds: Bounds
) {
    // 먼저 앵커 위아래의 공간을 비교해 메뉴를 열 기본 방향을 결정한다.
    const gap = 4;
    const below = bounds.bottom - anchor.bottom - gap;
    const above = anchor.top - bounds.top - gap;
    const placement = below < menu.height && above > below ? "top" : "bottom";
    const preferredTop = placement === "top" ? anchor.top - menu.height - gap : anchor.bottom + gap;

    // 선호 위치를 정한 뒤 좌표를 스크롤 영역 경계로 제한한다. 메뉴 자체의 크기는 호출자가 정한다.
    return {
        placement,
        top: Math.max(bounds.top, Math.min(preferredTop, bounds.bottom - menu.height)),
        left: Math.max(bounds.left, Math.min(anchor.right - menu.width, bounds.right - menu.width)),
    };
}
