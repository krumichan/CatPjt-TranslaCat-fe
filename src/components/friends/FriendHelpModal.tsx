"use client";

import { FriendHelpItem } from "@/components/friends/FriendHelpItem";
import { GuideHelpLink } from "@/components/common/GuideHelpLink";
import { MessageCircle, Search, Shield, UserPlus, UsersRound, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { createPortal } from "react-dom";

type FriendHelpModalVariant = "friendList" | "friendSearch";

type FriendHelpModalProps = {
    isOpen: boolean;
    variant: FriendHelpModalVariant;
    onClose: () => void;
};

/** 친구 검색 또는 친구 목록에 맞는 도움말을 표시한다. 브라우저에서 열렸을 때만 모달을 만들고 닫기 조작은 상위 화면에 전달한다. */
export default function FriendHelpModal({
    isOpen,
    variant,
    onClose,
}: FriendHelpModalProps) {
    const t = useTranslations("Social.friendListPage.help");

    // 열린 모달의 닫기 단축키를 등록하고, 닫힐 때 이벤트와 스크롤 제한을 해제한다.
    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                onClose();
            }
        };

        if (isOpen) {
            document.addEventListener("keydown", handleKeyDown);
        }

        return () => {
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [isOpen, onClose]);

    if (!isOpen || typeof document === "undefined") {
        return null;
    }

    // 어느 화면에서 열었는지에 따라 설명과 항목을 고른 뒤 같은 포털에서 표시한다.
    const items =
        variant === "friendSearch"
            ? [
                {
                    icon: <Search className="h-5 w-5" aria-hidden="true" />,
                    title: t("search.items.publicId.title"),
                    description: t("search.items.publicId.description"),
                },
                {
                    icon: (
                        <UserPlus
                            className="h-5 w-5"
                            aria-hidden="true"
                        />
                    ),
                    title: t("search.items.request.title"),
                    description: t("search.items.request.description"),
                },
                {
                    icon: (
                        <MessageCircle
                            className="h-5 w-5"
                            aria-hidden="true"
                        />
                    ),
                    title: t("search.items.friend.title"),
                    description: t("search.items.friend.description"),
                },
            ]
            : [
                {
                    icon: (
                        <UserPlus
                            className="h-5 w-5"
                            aria-hidden="true"
                        />
                    ),
                    title: t("list.items.find.title"),
                    description: t("list.items.find.description"),
                },
                {
                    icon: (
                        <MessageCircle
                            className="h-5 w-5"
                            aria-hidden="true"
                        />
                    ),
                    title: t("list.items.direct.title"),
                    description: t("list.items.direct.description"),
                },
                {
                    icon: (
                        <UsersRound
                            className="h-5 w-5"
                            aria-hidden="true"
                        />
                    ),
                    title: t("list.items.group.title"),
                    description: t("list.items.group.description"),
                },
                {
                    icon: (
                        <Shield
                            className="h-5 w-5"
                            aria-hidden="true"
                        />
                    ),
                    title: t("list.items.manage.title"),
                    description: t("list.items.manage.description"),
                },
            ];

    return createPortal(
        <div
            className="tc-backdrop fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 px-4 py-6 backdrop-blur-sm dark:bg-black/60"
            role="presentation"
            onClick={onClose}
        >
            <section
                role="dialog"
                aria-modal="true"
                className="tc-dialog w-full max-w-lg overflow-hidden rounded-[2rem] border border-slate-200 bg-white text-slate-950 shadow-2xl dark:border-white/10 dark:bg-slate-950 dark:text-white"
                onMouseDown={(event) => event.stopPropagation()}
                onClick={(event) => event.stopPropagation()}
            >
                <header className="flex items-start justify-between gap-4 p-5">
                    <div>
                        <p className="text-xs font-black uppercase tracking-[0.3em] text-orange-500">
                            {t("eyebrow")}
                        </p>
                        <h2 className="mt-2 text-xl font-black text-slate-950 dark:text-white">
                            {variant === "friendSearch"
                                ? t("search.title")
                                : t("list.title")}
                        </h2>
                        <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">
                            {variant === "friendSearch"
                                ? t("search.description")
                                : t("list.description")}
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={onClose}
                        aria-label={t("close")}
                        className="rounded-full p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-500 dark:hover:bg-white/10 dark:hover:text-white"
                    >
                        <X className="h-5 w-5" aria-hidden="true" />
                    </button>
                </header>

                <div className="space-y-3 border-t border-slate-200 p-5 dark:border-white/10">
                    {variant === "friendSearch" && (
                        <p className="rounded-2xl border border-dashed border-orange-200 bg-orange-50 px-4 py-3 text-sm font-bold leading-6 text-orange-700 dark:border-orange-400/30 dark:bg-orange-500/10 dark:text-orange-200">
                            {t("search.initialHint")}
                        </p>
                    )}

                    {items.map((item) => (
                        <FriendHelpItem
                            key={item.title}
                            icon={item.icon}
                            title={item.title}
                            description={item.description}
                        />
                    ))}
                    <div className="flex justify-end border-t border-slate-200 pt-3 dark:border-white/10">
                        <GuideHelpLink topic="chat/friends" variant="text" />
                    </div>
                </div>
            </section>
        </div>,
        document.body,
    );
}
