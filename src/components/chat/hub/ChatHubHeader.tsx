"use client";

import { ServiceHeading } from "@/components/service-select/ServiceHeading";
import { useState } from "react";
import { GroupDialog } from "@/components/friends/group/FriendGroupChatCreatePageContent";
import { Globe2, Mail, Plus, UserPlus } from "lucide-react";
import { useTranslations } from "next-intl";

import { GuideHelpLink } from "@/components/common/GuideHelpLink";
import { useOpenChatInvitationSummary } from "@/hooks/chat/useOpenChatInvitationSummary";
import { Link } from "@/navigation";

/** チャットの案内と公開ルームの各入口を表示する。招待の集計が正数のとき、受信箱リンクに未読数を添える。 */
export function ChatHubHeader({ friends = false, active = "rooms" }: {
    friends?: boolean;
    active?: "rooms" | "open" | "invites";
} = {}) {
    const [creating, setCreating] = useState(false);
    const t = useTranslations("ChatHub");
    const nav = useTranslations("Navigation");
    const invitationSummary = useOpenChatInvitationSummary();

    return (
        <section className="space-y-3 b-chat-head">
            <ServiceHeading art={friends ? "tm-pals" : "tm-speak"}
                title={friends ? nav("friendsTab") : t("title")} description={friends ? undefined : t("description")}>
                <GuideHelpLink topic="chat" variant="text" />
            </ServiceHeading>
            {!friends && (
                <>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <strong>{nav("chat")}</strong>
                        <div className="b-chat-actions flex flex-wrap items-center gap-2">
                            <Link href="/chat?tab=friends" className="tc-btn">{nav("friendsTab")}</Link>
                            <Link href="/chat?tab=friends&select=group" className="tc-btn b-small"
                                aria-haspopup="dialog" onClick={event => {
                                    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
                                    event.preventDefault();
                                    setCreating(true);
                                }}>
                                <UserPlus size={16} aria-hidden /> {nav("panel.group")}
                            </Link>
                            {creating && <GroupDialog close={() => setCreating(false)} />}
                            <Link href="/chat/open/new" data-testid="open-chat-create-link" className="tc-btn tc-fill"
                                aria-label={t("openChatCreate.label")}>
                                <Plus className="h-4 w-4" aria-hidden="true" />
                                {nav("panel.open")}
                            </Link>
                        </div>
                    </div>
                    <nav className="tc-tabs" aria-label={nav("chat")}>
                        <Link href="/chat" aria-current={active === "rooms" ? "page" : undefined}>{nav("panel.rooms")}</Link>
                        <Link href="/chat/open" aria-current={active === "open" ? "page" : undefined}
                            data-testid="open-chat-explore-link"
                            aria-label={t("openChatExplore.label")}>
                            <Globe2 className="h-4 w-4" aria-hidden="true" />
                            {nav("panel.openRooms")}
                        </Link>
                        <Link href="/chat/open/invitations" aria-current={active === "invites" ? "page" : undefined}
                            data-testid="open-chat-invitation-inbox-link"
                            aria-label={t("openInvitationInbox.label")}>
                            <Mail className="h-4 w-4" aria-hidden="true" />
                            {nav("panel.invites")}
                            {invitationSummary.unreadCount > 0 && (
                                <span className="rounded-full bg-indigo-500 px-2 py-0.5 text-xs text-white"
                                    aria-label={t("openInvitationInbox.unread", { count: invitationSummary.unreadCount })}>
                                    {invitationSummary.unreadCount}
                                </span>
                            )}
                        </Link>
                    </nav>
                </>
            )}
        </section>
    );
}
