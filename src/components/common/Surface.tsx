"use client";

import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";

interface SurfaceProps {
    title: string;
    children: ReactNode;
    onDismiss: () => void;
    className?: string;
    help?: ReactNode;
    busy?: boolean;
}

/** 상위 화면을 유지하면서 최상단 대화상자에 포커스를 가둔다. 닫을 때 호출자가 상태를 정리한다. */
export function Surface({ title, children, onDismiss, className = "", help, busy = false }: SurfaceProps) {
    const t = useTranslations("Navigation.panel");
    const heading = useId();
    const ref = useRef<HTMLDialogElement>(null);

    // 닫힐 때 브라우저가 원래 버튼에 포커스를 돌려줄 수 있도록 열기와 해제를 짝지어 둔다.
    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        el.showModal();
        return () => el.close();
    }, []);

    if (typeof document === "undefined") return null;

    return createPortal(
        <dialog
            ref={ref}
            className={`tc-dialog b-surface ${className}`}
            aria-labelledby={heading}
            onCancel={(event) => {
                event.preventDefault();
                event.stopPropagation();
                onDismiss();
            }}
            onKeyDown={(event) => {
                if (event.key === "Escape") event.stopPropagation();
            }}
            onClick={(event) => {
                event.stopPropagation();
                if (event.target !== event.currentTarget) return;

                const rect = event.currentTarget.getBoundingClientRect();
                if (event.clientX < rect.left || event.clientX > rect.right ||
                    event.clientY < rect.top || event.clientY > rect.bottom) onDismiss();
            }}
        >
            <header>
                <div className="flex min-w-0 items-center gap-1">
                    <h2 id={heading}>{title}</h2>
                    {help}
                </div>
                <button type="button" className="tc-mini" disabled={busy} aria-label={t("dismiss")} onClick={onDismiss}>
                    <X size={18} aria-hidden />
                </button>
            </header>
            <div className="b-body">{children}</div>
        </dialog>,
        document.body,
    );
}
