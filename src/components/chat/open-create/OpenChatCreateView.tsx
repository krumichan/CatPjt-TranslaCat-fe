"use client";

import { OpenChatCreateHeader } from "@/components/chat/open-create/OpenChatCreateHeader";
import { OpenChatCreateSummary } from "@/components/chat/open-create/OpenChatCreateSummary";
import { OpenChatOwnerProfileSection } from "@/components/chat/open-create/OpenChatOwnerProfileSection";
import { OpenChatRoomFormSection } from "@/components/chat/open-create/OpenChatRoomFormSection";
import type { UseOpenChatCreateResult } from "@/hooks/chat/openChatCreateTypes";

interface OpenChatCreateViewProps {
    controller: UseOpenChatCreateResult;
}

/** 部屋設定、オーナーのプロフィール、確認用の要約を組み合わせる。作成・再試行・移動の状態は受け取ったコントローラーに従う。 */
export function OpenChatCreateView({
    controller,
}: OpenChatCreateViewProps) {
    // 編集中の入力と送信結果を別々に受け取り、部分成功後も作成済みの部屋を指せるようにする。
    const { roomForm, submission } = controller;

    return (
        <main className="min-h-screen bg-slate-50 px-4 py-6 dark:bg-slate-950 sm:px-6">
            <div className="mx-auto w-full max-w-6xl pt-20">
                <OpenChatCreateHeader
                    createdRoomId={submission.createdRoomId}
                    isSubmitting={submission.isSubmitting}
                    onBack={submission.cancel}
                />

                <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1.08fr)_minmax(360px,0.92fr)]">
                    <OpenChatRoomFormSection controller={roomForm} />

                    <div className="space-y-6">
                        <OpenChatOwnerProfileSection
                            controller={submission}
                        />
                        <OpenChatCreateSummary
                            name={roomForm.name}
                            visibility={roomForm.visibility}
                            maxMemberCount={roomForm.maxMemberCount}
                        />
                    </div>
                </div>
            </div>
        </main>
    );
}
