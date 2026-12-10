import type { SupportNotification } from "@/types/supportNotification";

/** 알림이 가리키는 가계부 분석 또는 고객센터 상세 주소를 반환한다. 같은 상세의 새 알림도 구분할 수 있게 알림 ID를 포함한다. */
export function supportNotificationHref(item: SupportNotification): string {
    if (item.targetType === "ACCOUNT_BOOK") {
        const params = new URLSearchParams({
            spendingAnalysisJob: String(item.replyId),
            notificationId: String(item.id),
        });
        return `/account-books/${item.targetId}?${params.toString()}`;
    }


    // 가계부 경로를 분기한 후에는 남은 대상 유형에 해당하는 고객센터 탭을 선택한다.
    const tabs = {
        INQUIRY: "inquiries",
        NOTICE: "notices",
        MESSAGE: "messages",
    } as const;
    // 알림 식별자는 같은 내용을 보고 있어도 새 알림마다 상세를 다시 조회하게 한다.
    const params = new URLSearchParams({
        tab: tabs[item.targetType],
        id: String(item.targetId),
        notificationId: String(item.id),
    });

    // 답변 알림은 해당 문의 안에서도 새 답변 위치까지 연결한다.
    if (item.targetType === "INQUIRY" && item.replyId !== null) {
        params.set("replyId", String(item.replyId));
    }

    return `/support?${params.toString()}`;
}
