"use client";

import type { ReactNode } from "react";

/** 親の開閉状態に合わせて内容の表示とアクセシビリティ状態を切り替える。内容は開閉で再マウントしない。 */
export function DisclosureContent({
    id,
    isOpen,
    children,
    className = "",
}: {
    id?: string;
    isOpen: boolean;
    children: ReactNode;
    className?: string;
}) {
    return (
        <div
            id={id}
            aria-hidden={!isOpen}
            className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${isOpen ? "visible grid-rows-[1fr] opacity-100" : "invisible grid-rows-[0fr] opacity-0"
                }`}
        >
            <div className="min-h-0 overflow-hidden">
                <div className={className}>{children}</div>
            </div>
        </div>
    );
}
