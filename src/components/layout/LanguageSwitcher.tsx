"use client";

import { ChevronRight, Languages } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useLocale } from "next-intl";
import { notifyNavigationStarted } from "@/lib/navigationEvents";

import {
    localeMetadata,
    locales,
    type Locale,
} from "@/i18n/config";
import {
    usePathname,
    useRouter,
} from "@/navigation";

interface LanguageSwitcherProps {
    rowLabel?: string;
    placement?: "top" | "bottom";
    className?: string;
}

/** 現在のロケールを表示し、同じページを選択されたロケールで開く。メニューの外側または Escape で閉じる。 */
export default function LanguageSwitcher({
    rowLabel,
    placement = "bottom",
    className = "",
}: LanguageSwitcherProps) {
    const locale = useLocale() as Locale;
    const router = useRouter();
    const pathname = usePathname();

    const [isOpen, setIsOpen] = useState(false);
    const dropdownRef = useRef<HTMLDivElement>(null);

    // メニューを開いている間だけ、閉じるための文書イベントを購読する。
    useEffect(() => {
        const handleClickOutside = (
            event: MouseEvent,
        ) => {
            if (
                dropdownRef.current &&
                !dropdownRef.current.contains(
                    event.target as Node,
                )
            ) {
                setIsOpen(false);
            }
        };

        const handleKeyDown = (
            event: KeyboardEvent,
        ) => {
            if (event.key === "Escape") {
                setIsOpen(false);
            }
        };

        document.addEventListener(
            "mousedown",
            handleClickOutside,
        );
        document.addEventListener(
            "keydown",
            handleKeyDown,
        );

        return () => {
            document.removeEventListener(
                "mousedown",
                handleClickOutside,
            );
            document.removeEventListener(
                "keydown",
                handleKeyDown,
            );
        };
    }, []);

    // 現在のページからロケールを変更した後、選択メニューを閉じる。
    const handleLocaleChange = (
        nextLocale: Locale,
    ) => {
        if (nextLocale === locale) {
            setIsOpen(false);
            return;
        }

        notifyNavigationStarted();
        // 표시 언어만 바꾸고 현재 회차·검색 조건·번역 대상 등 화면 상태는 보존한다.
        const currentView = `${pathname}${window.location.search}${window.location.hash}`;
        router.replace(currentView, {
            locale: nextLocale,
        });

        setIsOpen(false);
    };

    const currentMetadata =
        localeMetadata[locale];

    const buttonClassName =
        "flex h-11 items-center justify-center gap-2 rounded-xl border border-black/10 bg-black/5 px-3 shadow-sm transition-all hover:bg-black/10 active:scale-95 dark:border-white/10 dark:bg-white/10 dark:hover:bg-white/20";

    const dropdownPositionClass =
        placement === "top"
            ? "bottom-full left-1/2 mb-2 -translate-x-1/2"
            : "left-1/2 top-full mt-2 -translate-x-1/2";

    const dropdownClassName = [
        "absolute z-[200] w-20 rounded-2xl border border-black/5 bg-white py-2 shadow-2xl backdrop-blur-xl animate-in fade-in zoom-in-95 duration-200 dark:border-white/10 dark:bg-zinc-900",
        dropdownPositionClass,
    ].join(" ");

    return (
        <div
            ref={dropdownRef}
            className={["relative", className]
                .filter(Boolean)
                .join(" ")}
        >
            <button
                type="button"
                onClick={() =>
                    setIsOpen((value) => !value)
                }
                aria-haspopup="menu"
                aria-expanded={isOpen}
                aria-label={rowLabel ?? "Language"}
                role={rowLabel ? "menuitem" : undefined}
                title={currentMetadata.name}
                className={rowLabel ? "b-row" : buttonClassName}
            >
                {rowLabel ? (
                    <>
                        <Languages size={18} aria-hidden />
                        <span>{rowLabel}</span>
                        <ChevronRight size={16} aria-hidden />
                    </>
                ) : (
                    <>
                        <span className="flex h-full -translate-y-[1.5px] items-center justify-center text-lg leading-none">
                            {currentMetadata.flag}
                        </span>
                        <span className={`flex items-center text-[10px] transition-transform ${isOpen ? "rotate-180" : ""}`}>
                            ▼
                        </span>
                    </>
                )}
            </button>

            {isOpen && (
                <div
                    role="menu"
                    className={dropdownClassName}
                >
                    {locales.map((loc) => (
                        <button
                            key={loc}
                            type="button"
                            role="menuitem"
                            aria-label={localeMetadata[loc].name}
                            onClick={() =>
                                handleLocaleChange(loc)
                            }
                            className={[
                                "flex w-full items-center justify-center px-4 py-2 text-sm transition-colors",
                                locale === loc
                                    ? "bg-blue-600/10 font-bold text-blue-600"
                                    : "text-gray-600 hover:bg-black/5 dark:text-zinc-400 dark:hover:bg-white/5",
                            ].join(" ")}
                        >
                    <span className="flex items-center text-base leading-none">
                        {localeMetadata[loc].flag}
                    </span>
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}
