"use client";

import { ChatSenderAvatar } from "@/components/chat/room/ChatSenderAvatar";
import { ChatTranslationBlock } from "@/components/chat/room/ChatTranslationBlock";
import { ChatReportDialog } from "@/components/chat/reports/ChatReportDialog";
import { reportCopy } from "@/features/chat-reports/copy";
import type { ReportTarget } from "@/features/chat-reports/model";
import type { ChatAiDisclosureType, ChatLanguageSettings, ChatMessage, } from "@/types/chat";
import { shouldShowOriginalMessageContent } from "@/utils/chat/chatTranslations";
import { chatMessageHidden, sanitizeChatMessage } from "@/utils/chat/chatMessagePrivacy";
import { Bot } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useState } from "react";

interface ChatMessageItemProps {
    message: ChatMessage;
    isMine: boolean;
    isOpenRoom: boolean;
    aiDisclosureType: ChatAiDisclosureType | null;
    languageSettings: ChatLanguageSettings | null;
    retryingTranslationKeys: string[];
    retryTranslationErrorKeys: string[];
    onOpenSenderProfile?: () => void;
    onOpenAiSenderProfile?: () => void;
    onRetryTranslation: (
        messageId: number,
        languageCode: string,
    ) => Promise<boolean>;
    onRefreshMessages: () => Promise<void>;
}

function formatMessageTime(value: string, locale: string) {
    try {
        return new Intl.DateTimeFormat(locale, {
            hour: "2-digit",
            minute: "2-digit",
        }).format(new Date(value));
    } catch {
        return "";
    }
}

/** サニタイズ済みの表示内容、翻訳、未読情報とプロフィール操作をメッセージ単位で描画する。非表示の内容や削除済みの作成者からは対象操作を作らない。 */
export function ChatMessageItem({
    message: receivedMessage,
    isMine,
    isOpenRoom,
    aiDisclosureType,
    languageSettings,
    retryingTranslationKeys,
    retryTranslationErrorKeys,
    onOpenSenderProfile,
    onOpenAiSenderProfile,
    onRetryTranslation,
    onRefreshMessages,
}: ChatMessageItemProps) {
    // 表示や操作のフラグを求める前に、非表示の内容を除いたメッセージに変換する。
    const message = sanitizeChatMessage(receivedMessage);
    const hidden = chatMessageHidden(message);
    const locale = useLocale();
    const copy = reportCopy(locale);
    const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);
    const closeReport = useCallback(() => setReportTarget(null), [setReportTarget]);
    const tMemberProfile = useTranslations("ChatRoom.memberProfile");
    const tReadStatus = useTranslations("ChatRoom.readStatus");
    const tAiMessage = useTranslations("ChatAi.message");
    const showOriginalContent = hidden || shouldShowOriginalMessageContent(
        message.translations,
        languageSettings,
    );
    const messageTime = formatMessageTime(message.createdAt, locale);
    // 公開区分と送信者種別から画像・ラベル・操作の組を確定してから、プロフィールとメッセージを描画する。
    const isAiMessage = message.senderType === "AI";
    const showAiBadge = isAiMessage && aiDisclosureType === "PUBLIC";
    const showSenderProfile =
        !isMine &&
        !hidden &&
        !message.authorDeleted &&
        (message.senderType === "USER" || message.senderType === "AI");
    const openSender =
        !isAiMessage && isOpenRoom ? message.sender ?? null : null;
    const senderDisplayName = message.authorDeleted ? "탈퇴한 사용자" : hidden ? "숨겨진 메시지" : isAiMessage
        ? message.senderName ?? tAiMessage("unknownName")
        : isOpenRoom
            ? openSender?.nickname ?? tMemberProfile("unknownUser")
            : message.senderName ?? tMemberProfile("unknownUser");
    const senderProfileImageUrl = isAiMessage
        ? message.senderProfileImageUrl
        : isOpenRoom
            ? openSender?.profileImageUrl ?? null
            : message.senderProfileImageUrl;
    const openProfileAction = isAiMessage
        ? onOpenAiSenderProfile
        : onOpenSenderProfile;
    const unreadMemberCount =
        typeof message.unreadMemberCount === "number"
            ? message.unreadMemberCount
            : 0;
    const showUnreadMemberCount =
        message.senderType !== "SYSTEM" &&
        message.messageType !== "SYSTEM" &&
        unreadMemberCount > 0;

    // 숨긴 내용·시스템·탈퇴 작성자는 신고 진입에 재노출하지 않는다. OPEN 대상은 방 안의 멤버 ID만 사용한다.
    const reportable =
        !isMine &&
        !hidden &&
        !message.authorDeleted &&
        message.status !== "DELETED" &&
        message.senderType !== "SYSTEM" &&
        message.messageType !== "SYSTEM";
    const memberTarget: ReportTarget | null = reportable && message.senderType === "USER"
        ? isOpenRoom && openSender?.openChatMemberId
            ? { roomId: message.chatRoomId, targetType: "MEMBER", targetOpenChatMemberId: openSender.openChatMemberId, displayName: senderDisplayName }
            : !isOpenRoom && message.senderUserId
                ? { roomId: message.chatRoomId, targetType: "MEMBER", targetUserId: message.senderUserId, displayName: senderDisplayName }
                : null
        : null;

    return (
        <div
            data-testid={
                isAiMessage ? `chat-ai-message-${message.id}` : undefined
            }
            className={`flex w-full items-start gap-2 ${isMine ? "justify-end" : "justify-start"
                }`}
        >
            {showSenderProfile && (
                <ChatSenderAvatar
                    messageId={message.id}
                    isOpenRoom={isOpenRoom}
                    displayName={senderDisplayName}
                    profileImageUrl={senderProfileImageUrl}
                    onOpenProfile={openProfileAction}
                    openProfileLabel={tMemberProfile("openProfile", {
                        nickname: senderDisplayName,
                    })}
                />
            )}

            <div
                className={`flex min-w-0 flex-1 flex-col ${isMine ? "items-end" : "items-start"
                    }`}
            >
                {!isMine && (
                    <div className="mb-1 flex flex-wrap items-center gap-1.5 px-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                        <span>{senderDisplayName}</span>
                        {showAiBadge && (
                            <span
                                data-testid={`chat-ai-badge-${message.id}`}
                                className="inline-flex items-center gap-1 rounded-full border border-violet-200 bg-violet-50 px-1.5 py-0.5 text-[9px] font-black text-violet-700 dark:border-violet-400/30 dark:bg-violet-500/10 dark:text-violet-200"
                            >
                                <Bot className="h-2.5 w-2.5" aria-hidden="true" />
                                {tAiMessage("badge")}
                            </span>
                        )}
                        {openSender && openSender.role !== "MEMBER" && (
                            <span className="rounded-full bg-orange-100 px-1.5 py-0.5 text-[9px] font-black text-orange-700 dark:bg-orange-400/15 dark:text-orange-200">
                                {tMemberProfile(`roles.${openSender.role}`)}
                            </span>
                        )}
                    </div>
                )}

                <div
                    className={`flex min-w-0 max-w-full items-end gap-1.5 sm:max-w-[86%] ${isMine ? "flex-row-reverse" : "flex-row"
                        }`}
                >
                    <div
                        data-testid={`chat-message-bubble-${message.id}`}
                        className={`min-w-0 max-w-full rounded-2xl px-3.5 py-2.5 shadow-sm [overflow-wrap:anywhere] ${isMine
                                ? "rounded-br-md bg-blue-600 text-white"
                                : "rounded-bl-md bg-white text-slate-900 dark:bg-slate-800 dark:text-white"
                            }`}
                    >
                        {showOriginalContent && (
                            <p className="whitespace-pre-wrap text-[15px] leading-6">
                                {message.content}
                            </p>
                        )}

                        {!hidden && <ChatTranslationBlock
                            messageId={message.id}
                            translations={message.translations}
                            isMine={isMine}
                            languageSettings={languageSettings}
                            retryingTranslationKeys={retryingTranslationKeys}
                            retryTranslationErrorKeys={
                                retryTranslationErrorKeys
                            }
                            onRetryTranslation={onRetryTranslation}
                            onRefreshMessages={onRefreshMessages}
                        />}
                    </div>

                    {(showUnreadMemberCount || messageTime) && (
                        <div
                            className={`mb-1 flex shrink-0 flex-col gap-0.5 ${isMine ? "items-end" : "items-start"
                                }`}
                        >
                            {showUnreadMemberCount && (
                                <span
                                    data-testid={`chat-message-unread-count-${message.id}`}
                                    aria-label={tReadStatus("unreadMembers", {
                                        count: unreadMemberCount,
                                    })}
                                    className="text-[11px] font-bold leading-none text-amber-500 dark:text-amber-300"
                                >
                                    {unreadMemberCount}
                                </span>
                            )}

                            {messageTime && (
                                <time
                                    dateTime={message.createdAt}
                                    className="text-[11px] font-semibold text-slate-400 dark:text-slate-500"
                                >
                                    {messageTime}
                                </time>
                            )}
                        </div>
                    )}
                </div>
                {reportable && (
                    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 px-1 text-[11px] text-slate-500 dark:text-slate-400">
                        <button type="button" data-testid={`chat-report-message-${message.id}`} onClick={() => setReportTarget({ roomId: message.chatRoomId, targetType: "MESSAGE", messageId: message.id, displayName: senderDisplayName })} className="min-h-7 underline-offset-2 hover:underline">{copy.message}</button>
                        {memberTarget && <button type="button" data-testid={`chat-report-member-${message.id}`} onClick={() => setReportTarget(memberTarget)} className="min-h-7 underline-offset-2 hover:underline">{copy.member}</button>}
                    </div>
                )}
            </div>
            {reportTarget && reportable && <ChatReportDialog target={reportTarget} onClose={closeReport} />}
        </div>
    );
}
