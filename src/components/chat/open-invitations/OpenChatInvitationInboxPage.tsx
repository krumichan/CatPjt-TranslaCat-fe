"use client";

import { useSession } from "next-auth/react";
import { OpenChatInvitationInboxContent } from "./OpenChatInvitationInboxContent";

export function OpenChatInvitationInboxPage() {
    const { data: session, status } = useSession();
    const accountKey = session?.loginSessionId
        ? `${session.loginSessionId}:${session.user?.email?.trim().toLowerCase() ?? ""}`
        : null;

    // key가 바뀌는 첫 렌더부터 새 인스턴스를 사용해 이전 계정 카드를 노출하지 않는다.
    return (
        <OpenChatInvitationInboxContent
            key={accountKey ?? "no-account"}
            accountKey={accountKey}
            loginSessionId={session?.loginSessionId ?? null}
            isSessionLoading={status === "loading"}
        />
    );
}
