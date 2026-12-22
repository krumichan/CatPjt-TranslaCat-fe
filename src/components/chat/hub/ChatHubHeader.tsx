"use client";

import { ServiceHeading } from "@/components/service-select/ServiceHeading";
import { Globe2, Mail, Plus } from "lucide-react";
import { useTranslations } from "next-intl";

import { GuideHelpLink } from "@/components/common/GuideHelpLink";
import { useOpenChatInvitationSummary } from "@/hooks/chat/useOpenChatInvitationSummary";
import { Link } from "@/navigation";

/** チャットの案内と公開ルームの各入口を表示する。招待の集計が正数のとき、受信箱リンクに未読数を添える。 */
export function ChatHubHeader({ friends = false }: { friends?: boolean } = {}) {
    const t = useTranslations("ChatHub");
    const nav = useTranslations("Navigation");
    const invitationSummary = useOpenChatInvitationSummary();

    return (
        <section className="space-y-3">
            <ServiceHeading art={friends ? "tm-pals" : "tm-speak"}
                title={friends ? nav("friendsTab") : t("title")} description={friends ? undefined : t("description")}>
                <GuideHelpLink topic="chat" variant="text" />
            </ServiceHeading>
            <div>
                <div className="flex shrink-0 flex-wrap gap-2">
                    <Link
                        href="/chat/open/invitations"
                        data-testid="open-chat-invitation-inbox-link"
                        className="inline-flex items-center justify-center gap-2 rounded-2xl border border-indigo-200 bg-white px-4 py-3 text-sm font-black text-indigo-700 transition hover:bg-indigo-50 dark:border-indigo-400/30 dark:bg-slate-900 dark:text-indigo-200"
                    >
                        <Mail className="h-4 w-4" aria-hidden="true" />
                        {t("openInvitationInbox.label")}
                        {invitationSummary.unreadCount > 0 && (
                            <span className="rounded-full bg-indigo-500 px-2 py-0.5 text-xs text-white" aria-label={t("openInvitationInbox.unread", { count: invitationSummary.unreadCount })}>
                                {invitationSummary.unreadCount}
                            </span>
                        )}
                    </Link>
                    <Link
                        href="/chat/open"
                        data-testid="open-chat-explore-link"
                        className="inline-flex items-center justify-center gap-2 rounded-2xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm font-black text-indigo-600 transition hover:border-indigo-300 hover:bg-indigo-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 dark:border-indigo-400/30 dark:bg-indigo-500/10 dark:text-indigo-200 dark:hover:bg-indigo-500/20 dark:focus-visible:ring-offset-slate-900"
                    >
                        <Globe2 className="h-4 w-4" aria-hidden="true" />
                        {t("openChatExplore.label")}
                    </Link>
                    <Link
                        href="/chat/open/new"
                        data-testid="open-chat-create-link"
                        className="inline-flex items-center justify-center gap-2 rounded-2xl bg-indigo-500 px-4 py-3 text-sm font-black text-white shadow-sm transition hover:bg-indigo-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 dark:bg-indigo-400 dark:text-slate-950 dark:hover:bg-indigo-300 dark:focus-visible:ring-offset-slate-900"
                    >
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        {t("openChatCreate.label")}
                    </Link>
                </div>
            </div>
        </section>
    );
}
