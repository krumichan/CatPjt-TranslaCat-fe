import { useLayoutEffect, useRef, type RefObject } from "react";
import { Pencil } from "lucide-react";
import { positionReceiptActionMenu } from "@/utils/account-book/receiptActionMenu";

/** 본문 포털에 메뉴를 배치하고 바깥 상호작용을 감시한다. 메뉴가 사라지면 화면과 문서 리스너를 모두 제거한다. */
export function ReceiptRowMenuPanel({ id, trigger, close, label, editLabel, onEdit }: {
    id: string; trigger: RefObject<HTMLButtonElement | null>;
    close: (restoreFocus: boolean) => void; label: string; editLabel: string;
    onEdit: (trigger: HTMLButtonElement) => void;
}) {
    const panel = useRef<HTMLDivElement>(null);
    const action = useRef<HTMLButtonElement>(null);
    useLayoutEffect(() => {
        // 표의 overflow 밖에 띄우되 스크롤 본문과 화면의 교집합 안에 배치한다.
        const updatePosition = () => {
            if (!trigger.current || !panel.current) return;
            const viewport = window.visualViewport;
            const left = (viewport?.offsetLeft ?? 0) + 8;
            const top = (viewport?.offsetTop ?? 0) + 8;
            const right = left + (viewport?.width ?? window.innerWidth) - 16;
            const bottom = top + (viewport?.height ?? window.innerHeight) - 16;
            const body = trigger.current.closest('[data-testid="receipt-review-scroll-body"]')?.getBoundingClientRect();
            const bounds = {
                left,
                right,
                top: Math.max(top, body?.top ?? top),
                bottom: Math.min(bottom, body?.bottom ?? bottom)
            };
            const anchor = trigger.current.getBoundingClientRect();
            const menu = panel.current.getBoundingClientRect();
            const position = positionReceiptActionMenu(anchor, menu, bounds);
            panel.current.style.top = `${position.top}px`;
            panel.current.style.left = `${position.left}px`;
            panel.current.style.maxHeight = `${Math.max(0, bounds.bottom - bounds.top)}px`;
            panel.current.style.visibility = "visible";
            panel.current.dataset.placement = position.placement;
        };
        // 보이는 영역 안에 먼저 배치한 뒤 첫 항목에 포커스를 주어 화면이 스크롤되지 않게 한다.
        updatePosition();
        action.current?.focus({ preventScroll: true });

        // 외부로 이동한 포커스는 그대로 보존하고, 스크롤이나 크기 변경에만 메뉴 위치를 다시 맞춘다.
        const onPointerDown = (event: PointerEvent) => {
            if (!panel.current?.contains(event.target as Node) && !trigger.current?.contains(event.target as Node)) close(false);
        };
        const onFocus = (event: FocusEvent) => {
            if (!panel.current?.contains(event.target as Node) && !trigger.current?.contains(event.target as Node)) close(false);
        };
        document.addEventListener("pointerdown", onPointerDown);
        document.addEventListener("focusin", onFocus);
        window.addEventListener("scroll", updatePosition, true);
        window.addEventListener("resize", updatePosition);
        window.visualViewport?.addEventListener("resize", updatePosition);
        window.visualViewport?.addEventListener("scroll", updatePosition);
        return () => {
            document.removeEventListener("pointerdown", onPointerDown);
            document.removeEventListener("focusin", onFocus);
            window.removeEventListener("scroll", updatePosition, true);
            window.removeEventListener("resize", updatePosition);
            window.visualViewport?.removeEventListener("resize", updatePosition);
            window.visualViewport?.removeEventListener("scroll", updatePosition);
        };
    }, [trigger, close]);

    return (
        <div ref={panel} id={id} role="menu" aria-label={label} data-testid="receipt-row-menu"
            style={{ visibility: "hidden" }}
            className="fixed z-10020 w-40 max-w-[calc(100vw-1rem)] overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl dark:border-white/15 dark:bg-zinc-800"
            onKeyDown={(event) => {
                if (event.key === "Escape" || event.key === "Tab") {
                    if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); }
                    close(true);
                } else if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
                    event.preventDefault();
                    action.current?.focus();
                }
            }}>
            <button ref={action} role="menuitem" type="button"
                onClick={() => {
                    // 메뉴 자체는 사라지므로, 모달 닫기 후 포커스는 행의 점 메뉴로 돌린다.
                    const target = trigger.current;
                    close(false);
                    if (target) onEdit(target);
                }}
                className="flex min-h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm font-semibold text-orange-700 hover:bg-orange-50 focus:bg-orange-50 focus:outline-none dark:text-orange-300 dark:hover:bg-white/10 dark:focus:bg-white/10">
                <Pencil size={15} />{editLabel}
            </button>
        </div>
    );
}
