import { useEffect, useState } from "react";
import { reportCopy } from "@/features/chat-reports/copy";
import { type ReportDetail } from "@/features/chat-reports/model";

/** 선택한 신고에 포함된 증거를 표시한다. */
export function ReportEvidence({ detail, copy }: { detail: ReportDetail; copy: ReturnType<typeof reportCopy> }) {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        const remaining = Date.parse(detail.evidenceExpiresAt) - Date.now();
        if (remaining <= 0) return;
        const timer = setTimeout(() => setNow(Date.now()), Math.min(remaining + 10, 2147483647));
        return () => clearTimeout(timer);
    }, [detail.evidenceExpiresAt, now]);
    const expired = detail.evidenceExpired || Date.parse(detail.evidenceExpiresAt) <= now;
    return <div className="mt-4 rounded-2xl bg-slate-100 p-4 dark:bg-slate-800"><h3 className="text-sm font-bold">{copy.evidence}</h3>{expired ? <p className="mt-2 text-sm">{copy.expired}</p> : <><p className="mt-2 break-words text-sm font-bold">{detail.evidenceSenderDisplay}</p><p className="mt-2 whitespace-pre-wrap break-words text-sm">{detail.evidenceContent}</p></>}</div>;
}
