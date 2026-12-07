import { useCallback, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MoreHorizontal } from "lucide-react";
import { useTranslations } from "next-intl";
import { ReceiptRowMenuPanel } from "./ReceiptRowMenuPanel";

type Props = { index: number; disabled: boolean; onEdit: (trigger: HTMLButtonElement) => void };

export default function ReceiptRowActionMenu({ index, disabled, onEdit }: Props) {
    const t = useTranslations("AccountBook.detail.transactionModal.receipt.review");
    const [open, setOpen] = useState(false);
    const trigger = useRef<HTMLButtonElement>(null);
    const id = useId();
    const expanded = open && !disabled;
    const close = useCallback((restoreFocus: boolean) => {
        setOpen(false);
        if (restoreFocus) trigger.current?.focus();
    }, []);
    return (
        <>
            <button ref={trigger} type="button" disabled={disabled}
                data-testid="receipt-row-menu-trigger"
                aria-label={t("rowMenu", { index: index + 1 })}
                aria-haspopup="menu" aria-expanded={expanded} aria-controls={expanded ? id : undefined}
                onClick={() => setOpen(!open)}
                onKeyDown={(event) => {
                    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                        event.preventDefault();
                        setOpen(true);
                    }
                }}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-white/70 focus-visible:outline-2 focus-visible:outline-orange-500 dark:text-slate-300 dark:hover:bg-black/30">
                <MoreHorizontal size={18} />
            </button>
            {expanded && createPortal(
                <ReceiptRowMenuPanel id={id} trigger={trigger} close={close}
                    label={t("rowMenu", { index: index + 1 })} editLabel={t("reviewEdit")}
                    onEdit={onEdit} />, document.body)}
        </>
    );
}
