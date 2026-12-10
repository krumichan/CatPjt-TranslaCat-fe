"use client";

import { UrgentNoticeModal } from "@/components/support/UrgentNoticeModal";
import { useUrgentNotices } from "@/hooks/support/useUrgentNotices";

/** 지정된 로그인 범위의 긴급 공지를 확인한다. 표시할 공지가 없으면 빈 값을 반환하며 다음 공지로 넘어갈 때 모달을 새로 구성한다. */
export function UrgentNoticeSmartModal({ owner, loginSessionId }: { owner: string; loginSessionId: string }) {
    const controller = useUrgentNotices(owner, loginSessionId);

    if (!controller.notice) {
        return null;
    }

    return <UrgentNoticeModal
        key={controller.notice.id}
        controller={controller}
        notice={controller.notice}
    />;
}
