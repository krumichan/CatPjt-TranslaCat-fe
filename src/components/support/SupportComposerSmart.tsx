"use client";

import { useTranslations } from "next-intl";

import { SupportComposerView } from "@/components/support/SupportComposerView";
import { useSupportComposer } from "@/hooks/support/useSupportComposer";
import type { SupportController } from "@/hooks/support/useSupportController";

/** 편집 대상 공지 또는 관련 쪽지를 바탕으로 입력의 초기값을 만든다. 실제 초안 관리와 제출은 하위 작성 화면에 위임한다. */
export function SupportComposerSmart({ controller }: { controller: SupportController }) {
    const t = useTranslations("Support");
    const { detail, isEditing, relatedMessage } = controller;

    // 편집 중에는 저장한 제목·내용을 우선하고, 새 문의일 때만 관련 쪽지 제목과 연결 정보를 사용한다.
    const composer = useSupportComposer({
        title: isEditing && detail
            ? detail.title
            : relatedMessage
                ? t("messages.relatedTitle", { title: relatedMessage.title }).slice(0, 200)
                : "",
        content: isEditing && detail ? detail.content : "",
        category: "GENERAL",
        noticeType: isEditing && detail && "noticeType" in detail ? detail.noticeType : "NORMAL",
        recipient: null,
        relatedMessageId: relatedMessage?.id,
    });

    return <SupportComposerView controller={controller} composer={composer} />;
}
