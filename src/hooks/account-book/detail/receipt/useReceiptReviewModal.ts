import { useEffect, useRef, type RefObject } from "react";

type Params = {
    returnFocusRef: RefObject<HTMLElement | null>;
    onClose: () => void;
};

/** 영수증 검토 모달에 키보드 포커스를 가둔다. 닫으면 배경의 접근성을 복원하고 원래 요소 또는 검토 목록에 포커스를 돌려준다. */
export function useReceiptReviewModal({ returnFocusRef, onClose }: Params) {
    const dialogRef = useRef<HTMLDivElement>(null);
    useEffect(
        () => {
            // 모달을 열기 전에 돌아갈 요소와 배경의 기존 상태를 캡처한다. 그다음 배경을 키보드와 보조 기술에서 제외한다.
            const parent = document.getElementById("transaction-form-dialog");
            const returnFocusTarget = returnFocusRef.current;
            const previousAriaHidden = parent?.getAttribute("aria-hidden");
            if (parent) {
                parent.inert = true;
                parent.setAttribute("aria-hidden", "true");
            }
            const focusables = () => Array.from(dialogRef.current?.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])') ?? []);
            window.setTimeout(
                () => (dialogRef.current?.querySelector<HTMLElement>("[data-receipt-initial-focus]")
                    ?? focusables()[0] ?? dialogRef.current)?.focus(),
                0
            );

            // Escape는 이 모달만 닫고 Tab은 렌더링 이후 활성 상태를 다시 읽어 첫 요소와 마지막 요소 사이를 순환한다.
            const onKeyDown = (event: KeyboardEvent) => {
                if (event.key === "Escape") {
                    event.preventDefault();
                    event.stopPropagation();
                    onClose();
                    return;
                }
                if (event.key !== "Tab")
                    return;
                const available = focusables();
                if (!available.length) {
                    event.preventDefault();
                    return;
                }
                const first = available[0];
                const last = available.at(-1)!;
                if (event.shiftKey && document.activeElement === first) {
                    event.preventDefault();
                    last.focus();
                } else if (!event.shiftKey && document.activeElement === last) {
                    event.preventDefault();
                    first.focus();
                }
            };

            document.addEventListener("keydown", onKeyDown, true);
            return () => {
                document.removeEventListener("keydown", onKeyDown, true);
                if (parent) {
                    parent.inert = false;
                    if (previousAriaHidden == null)
                        parent.removeAttribute("aria-hidden");
                    else
                        parent.setAttribute("aria-hidden", previousAriaHidden);
                }

                // 먼저 배경을 다시 활성화한다. 그다음 원래 요소가 DOM에 남아 있을 때 포커스를 복원할 수 있다.
                window.setTimeout(
                    () => {
                        if (returnFocusTarget?.isConnected)
                            returnFocusTarget.focus();
                        else
                            document.getElementById("receipt-review-list")?.focus();
                    },
                    0
                );
            };
        },
        [onClose, returnFocusRef]
    );
    return dialogRef;
}
