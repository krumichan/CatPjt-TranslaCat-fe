"use client";

import { useSession } from "next-auth/react";
import { useLocale } from "next-intl";
import { reportCopy } from "@/features/chat-reports/copy";
import { OwnedReports } from "./OwnedReports";

export default function AdminChatReportsPage() {
    const { data: session, status } = useSession();
    const copy = reportCopy(useLocale());
    if (status === "loading") return <p className="px-6 pt-24">{copy.loading}</p>;
    if (session?.user.role !== "ADMIN" || !session.loginSessionId) return <p className="px-6 pt-24" role="alert">{copy.forbidden}</p>;
    return <OwnedReports key={session.loginSessionId} owner={session.loginSessionId} />;
}
