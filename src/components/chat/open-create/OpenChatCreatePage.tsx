"use client";

import { useTranslations } from "next-intl";
import { Surface } from "@/components/common/Surface";
import { OpenChatCreateView } from "@/components/chat/open-create/OpenChatCreateView";
import { useOpenChatCreate } from "@/hooks/chat/useOpenChatCreate";

/** 기존 생성 경로와 취소 핸들러를 사용해 작성 상태를 유지한다. */
export function OpenChatCreatePage() {
    const t = useTranslations("ChatHub");
    const controller = useOpenChatCreate();

    return (
        <Surface title={t("openChatCreate.label")} className="b-room-create"
            onDismiss={() => { if (!controller.submission.isSubmitting) controller.submission.cancel(); }}>
            <OpenChatCreateView controller={controller} />
        </Surface>
    );
}
