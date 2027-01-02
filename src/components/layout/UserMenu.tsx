"use client";

import {
    CircleUserRound,
    Headset,
    LogIn,
    LogOut,
    Settings,
    UserRound,
} from "lucide-react";
import { signOut, useSession } from "next-auth/react";
import { useLocale, useTranslations } from "next-intl";
import {
    useEffect,
    useRef,
    useState,
} from "react";

import { Link } from "@/navigation";
import { notifyAuthSignOutStarted } from "@/lib/authEvents";

/** 現在の認証状態に応じてユーザーメニューを表示する。ログアウト時は認証終了を通知し、現在の言語の入口へ戻る。 */
export default function UserMenu() {
    const { data: session, status } = useSession();
    const t = useTranslations("Navigation");
    const locale = useLocale();

    const [isOpen, setIsOpen] = useState(false);
    const menuRef = useRef<HTMLDivElement>(null);

    // メニューを開いている間だけ閉じるための画面イベントを受け取る。
    useEffect(() => {
        if (!isOpen) {
            return;
        }

        const handlePointerDown = (event: MouseEvent) => {
            if (
                menuRef.current &&
                !menuRef.current.contains(
                    event.target as Node,
                )
            ) {
                setIsOpen(false);
            }
        };

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                setIsOpen(false);
            }
        };

        document.addEventListener(
            "mousedown",
            handlePointerDown,
        );
        document.addEventListener(
            "keydown",
            handleKeyDown,
        );

        return () => {
            document.removeEventListener(
                "mousedown",
                handlePointerDown,
            );
            document.removeEventListener(
                "keydown",
                handleKeyDown,
            );
        };
    }, [isOpen]);

    // メニューを閉じて終了を先に通知し、セッションのログアウト要求を送る。
    const handleLogout = async () => {
        setIsOpen(false);
        notifyAuthSignOutStarted();
        await signOut({
            callbackUrl: `/${locale}`,
        });
    };

    // ヘッダーには表示名だけを使い、メールへのフォールバックはメニュー内に限定する。
    const displayName = session?.user?.name?.trim();
    const userName =
        session?.user?.name ??
        session?.user?.email ??
        "";

    return (
        <div ref={menuRef} className="relative">
            <button
                type="button"
                onClick={() => setIsOpen((value) => !value)}
                aria-haspopup="menu"
                aria-expanded={isOpen}
                aria-label={t("userMenu")}
                data-testid="user-menu-toggle"
                className="tc-profile"
            >
                <span aria-hidden="true">
                    {displayName ? Array.from(displayName)[0] : <CircleUserRound className="h-5 w-5" />}
                </span>
                {displayName && (
                    <span className="hidden max-w-32 truncate pr-2 text-sm font-semibold md:block">
                        {displayName}
                    </span>
                )}
            </button>

            {isOpen && (
                <div
                    role="menu"
                    aria-label={t("userMenu")}
                    className="absolute right-0 top-[calc(100%+0.65rem)] z-[150] w-64 overflow-hidden rounded-2xl border border-slate-200 bg-white p-2 shadow-2xl dark:border-white/10 dark:bg-slate-900"
                >
                    {status === "authenticated" ? (
                        <>
                            <div className="mb-2 rounded-xl bg-slate-50 px-3 py-3 dark:bg-white/5">
                                <p className="truncate text-sm font-black text-slate-900 dark:text-white">
                                    {userName}
                                </p>
                                <p className="mt-1 text-xs text-slate-400">
                                    {t("welcome")}
                                </p>
                            </div>

                            <Link
                                href="/settings/profile"
                                role="menuitem"
                                onClick={() =>
                                    setIsOpen(false)
                                }
                                className="flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-sm font-bold text-slate-600 transition hover:bg-slate-100 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
                            >
                                <UserRound
                                    className="h-4.5 w-4.5"
                                    aria-hidden="true"
                                />
                                {t("profile")}
                            </Link>

                            <Link
                                href="/settings"
                                role="menuitem"
                                onClick={() =>
                                    setIsOpen(false)
                                }
                                className="flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-sm font-bold text-slate-600 transition hover:bg-slate-100 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
                            >
                                <Settings
                                    className="h-4.5 w-4.5"
                                    aria-hidden="true"
                                />
                                {t("settings")}
                            </Link>

                            <Link
                                href="/support"
                                role="menuitem"
                                onClick={() => setIsOpen(false)}
                                className="flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-sm font-bold text-slate-600 transition hover:bg-slate-100 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
                            >
                                <Headset className="h-4.5 w-4.5" aria-hidden="true" />
                                {t("support")}
                            </Link>

                            <div className="my-1 border-t border-slate-200 dark:border-white/10" />

                            <button
                                type="button"
                                role="menuitem"
                                onClick={() =>
                                    void handleLogout()
                                }
                                className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm font-bold text-red-600 transition hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-950/30"
                            >
                                <LogOut
                                    className="h-4.5 w-4.5"
                                    aria-hidden="true"
                                />
                                {t("logout")}
                            </button>
                        </>
                    ) : (
                        <Link
                            href="/login"
                            role="menuitem"
                            onClick={() => setIsOpen(false)}
                            className="flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-sm font-bold text-slate-600 transition hover:bg-slate-100 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
                        >
                            <LogIn
                                className="h-4.5 w-4.5"
                                aria-hidden="true"
                            />
                            {t("login")}
                        </Link>
                    )}
                </div>
            )}
        </div>
    );
}
