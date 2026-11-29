"use client";

import { useSession } from "next-auth/react";

import { AccountPracticePlans } from "./AccountPracticePlans";
import type { LearningPlanWorkspaceView } from "./LearningPlanWorkspace";

/** セッションをキーにし、切り替え時に自動出題プランの編集状態を破棄する。 */
export function AutoPracticePlans({ workspace }: { workspace: LearningPlanWorkspaceView }) {
    const session = useSession().data;
    const owner = session?.user?.publicId;
    return <AccountPracticePlans key={[owner, session?.loginSessionId].join(":")} owner={owner} view={workspace} />;
}
