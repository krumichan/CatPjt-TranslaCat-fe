"use client";

import { useSession } from "next-auth/react";
import { type ReportTarget } from "@/features/chat-reports/model";
import { keyFor } from "./chatReportScope";
import { OwnedReportDialog } from "./OwnedReportDialog";

export function ChatReportDialog({ target, onClose }: { target: ReportTarget; onClose: () => void }) {
    const { data, status } = useSession();
    const owner = status === "authenticated" ? data.loginSessionId : null;
    return owner ? <OwnedReportDialog key={keyFor(owner, target)} owner={owner} target={target} onClose={onClose} /> : null;
}
