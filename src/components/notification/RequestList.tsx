"use client";

import { useTranslations } from "next-intl";
import NotificationInvitationPanel from "./NotificationInvitationPanel";
import { useNotificationCenter } from "./useNotificationCenter";

/** 기존 알림 센터의 요청별 처리 상태와 콜백을 그대로 사용한다. 선택한 분류만 표시한다. */
export function RequestList({ kind }: { kind: "received" | "sent" | "books" }) {
    const nav = useTranslations("Navigation.panel");
    const state = useNotificationCenter();
    const books = kind === "books";
    const received = kind === "received";
    const sent = kind === "sent";

    if (sent && !state.isSentFriendRequestLoading && !state.isSentFriendRequestError &&
        state.sentFriendRequests.length === 0) {
        return <p className="tc-panel p-6 text-center" role="status">{nav("noSent")}</p>;
    }

    return (
        <div className="b-requests">
            <NotificationInvitationPanel
                accountBookInvitations={books ? state.accountBookInvitations : []}
                isAccountBookInvitationLoading={books && state.isAccountBookInvitationLoading}
                isAccountBookInvitationError={books && state.isAccountBookInvitationError}
                processingAccountBookInvitationId={state.processingAccountBookInvitationId}
                onAcceptAccountBookInvitation={state.handleAcceptInvitation}
                onRejectAccountBookInvitation={state.handleRejectInvitation}
                receivedFriendRequests={received ? state.receivedFriendRequests : []}
                sentFriendRequests={sent ? state.sentFriendRequests : []}
                isReceivedFriendRequestLoading={received && state.isReceivedFriendRequestLoading}
                isReceivedFriendRequestError={received && state.isReceivedFriendRequestError}
                isSentFriendRequestLoading={sent && state.isSentFriendRequestLoading}
                isSentFriendRequestError={sent && state.isSentFriendRequestError}
                processingFriendRequestId={state.processingFriendRequestId}
                processingFriendRequestAction={state.processingFriendRequestAction}
                onAcceptFriendRequest={state.handleAcceptFriendRequest}
                onRejectFriendRequest={state.handleRejectFriendRequest}
                onCancelFriendRequest={state.handleCancelFriendRequest}
            />
        </div>
    );
}
