"use client";

import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, type ComponentPropsWithRef, type SyntheticEvent } from "react";
import { Surface } from "./Surface";

/** 기존 select의 값, 폼 검증, 변경 이벤트를 유지하고 단일 선택만 공통 선택창으로 연다. */
export function Choice(props: ComponentPropsWithRef<"select">) {
    const t = useTranslations("Navigation.panel");
    const [field, setField] = useState<HTMLSelectElement | null>(null);

    // 다중 선택, 목록, 비활성 필드는 브라우저의 기본 동작을 유지한다.
    const open = (event: SyntheticEvent<HTMLSelectElement>) => {
        const node = event.currentTarget;
        if (event.defaultPrevented || document.fullscreenElement || node.multiple || node.size > 1 || node.disabled) return;
        event.preventDefault();
        node.focus({ preventScroll: true });
        setField(node);
    };

    // 선택지의 실제 객체와 현재 상태를 재검사해 비동기 갱신 중의 잘못된 선택을 막는다.
    const choose = (option: HTMLOptionElement) => {
        if (!field?.isConnected || field.matches(":disabled") || option.matches(":disabled")) return;
        if (field.options[option.index] !== option) return;
        setField(null);
        if (option.selected) return;
        field.selectedIndex = option.index;
        field.dispatchEvent(new Event("input", { bubbles: true }));
        field.dispatchEvent(new Event("change", { bubbles: true }));
    };

    const title = field?.getAttribute("aria-label") ||
        field?.labels?.[0]?.querySelector("span")?.textContent ||
        field?.labels?.[0]?.firstChild?.textContent?.trim() || t("pick");

    return (
        <>
            <select {...props} data-b-choice=""
                onPointerDown={(event) => {
                    props.onPointerDown?.(event);
                    if (event.button === 0 && event.pointerType === "mouse") open(event);
                }}
                onMouseDown={(event) => {
                    props.onMouseDown?.(event);
                    if (event.button === 0) open(event);
                }}
                onKeyDown={(event) => {
                    props.onKeyDown?.(event);
                    if (event.key === "Enter" || event.key === " ") open(event);
                }}
            />
            {field && (
                <Surface title={title} className="tc-options" onDismiss={() => setField(null)}>
                    {Array.from(field.options).filter((o) => !o.hidden).map((option) => (
                        <button key={option.index} type="button" className="b-row" disabled={option.matches(":disabled")}
                            aria-pressed={option.selected} onClick={() => choose(option)}>
                            <span>{option.label}</span>
                            <span className="b-mark" aria-hidden>
                                {option.selected && <Check size={13} strokeWidth={3.2} />}
                            </span>
                        </button>
                    ))}
                </Surface>
            )}
        </>
    );
}
