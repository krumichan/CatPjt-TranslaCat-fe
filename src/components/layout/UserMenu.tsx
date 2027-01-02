"use client";

import { BookOpen, ChevronRight, CircleUserRound, Headset, LogIn, LogOut, Settings, Shield, UserRound } from "lucide-react";
import { signOut, useSession } from "next-auth/react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";

import { Surface } from "@/components/common/Surface";
import { Link } from "@/navigation";
import { notifyAuthSignOutStarted } from "@/lib/authEvents";

/** 認証状態に応じた入口を表示し、認証終了の通知をサインアウトより先に送る。 */
export default function UserMenu() {
    const { data: session, status } = useSession();
    const t = useTranslations("Navigation");
    const locale = useLocale();
    const [isOpen, setIsOpen] = useState(false);
    const close = () => setIsOpen(false);
    const links = [
        ["/settings/profile", "profile", UserRound],
        ["/settings", "settings", Settings],
        ["/settings/account", "panel.account", Shield],
        ["/support", "support", Headset],
        ["/guides", "panel.handbook", BookOpen],
    ] as const;

    // セッション終了後、選択中のロケールに戻る。
    const handleLogout = async () => {
        close();
        notifyAuthSignOutStarted();
        await signOut({ callbackUrl: `/${locale}` });
    };

    return (
        <>
            <button type="button" onClick={() => setIsOpen(true)} aria-haspopup="dialog"
                aria-expanded={isOpen} aria-label={t("userMenu")} data-testid="user-menu-toggle"
                className="tc-profile b-profile">
                <CircleUserRound size={20} aria-hidden />
            </button>
            {isOpen && (
                <Surface className="b-user-sheet" title={t("userMenu")} onDismiss={close}>
                    <div role="menu" aria-label={t("userMenu")}>
                        {status === "authenticated" ? (
                            <>
                                <div className="b-account">
                                    <CircleUserRound size={32} aria-hidden="true" />
                                    <div>
                                        <strong>{session?.user?.name ?? session?.user?.email}</strong>
                                        {session?.user?.publicId && <small>{session.user.publicId}</small>}
                                    </div>
                                </div>
                                {links.map(([href, label, Icon]) => (
                                    <Link href={href} key={href} role="menuitem" className="b-row"
                                        locale={href === "/guides" && locale === "learning" ? "ja" : locale}
                                        onClick={close}>
                                        <Icon aria-hidden size={18} />
                                        <span>{t(label)}</span>
                                        <ChevronRight aria-hidden size={16} />
                                    </Link>
                                ))}
                                <button type="button" role="menuitem" className="b-row" onClick={handleLogout}>
                                    <LogOut aria-hidden size={18} /> {t("logout")}
                                </button>
                            </>
                        ) : (
                            <Link href="/login" role="menuitem" onClick={close} className="b-row">
                                <LogIn aria-hidden size={18} /> {t("login")}
                            </Link>
                        )}
                    </div>
                </Surface>
            )}
        </>
    );
}
