"use client";

import { useSession } from "next-auth/react";

import { AccountPracticePlans } from "./AccountPracticePlans";
import type { LearningPlanWorkspaceView } from "./LearningPlanWorkspace";

/** セッションをキーにし、切り替え時に自動出題プランの編集状態を破棄する。 */
/**
 * ログイン利用者とセッションに紐づく自動練習設定を表示する。ログイン範囲が変わった場合は前の設定画面を作り直す。
 */
export function AutoPracticePlans({ workspace }: { workspace: LearningPlanWorkspaceView }) {
    const session = useSession().data;
    const owner = session?.user?.publicId;
    // 利用者または認証セッションが変わったら、編集途中の値が別の範囲に残らないようにする。
    return <AccountPracticePlans
        key={[owner, session?.loginSessionId].join(":")}
        owner={owner}
        view={workspace}
    />;
}
