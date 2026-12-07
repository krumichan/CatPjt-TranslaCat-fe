import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { BoardEntry } from "@/types/board";
import type { ThreadContext } from "./boardThreadContext";
import { BoardEntryContent } from "./BoardEntryContent";

const MAX_REPLY_DEPTH = 8;

/** 댓글 본문을 표시하고 사용자가 펼쳤을 때만 하위 댓글을 렌더링한다. */
export function BoardReply({ entry, context, depth, onChanged, children }: {
    entry: BoardEntry;
    context: ThreadContext;
    depth: number;
    onChanged: () => Promise<void>;
    children: ReactNode;
}) {
    const t = useTranslations("Board");
    const [expanded, setExpanded] = useState(false);

    return (
        <>
            <BoardEntryContent entry={entry} context={context} onUpdated={onChanged} onDeleted={onChanged} />
            {depth < MAX_REPLY_DEPTH && (
                <button type="button" className="text-sm font-medium text-violet-600 dark:text-violet-300"
                    aria-expanded={expanded} onClick={() => setExpanded((value) => !value)}>
                    {t(expanded ? "hideReplies" : "showReplies")}
                </button>
            )}
            {expanded && (
                <div className="border-l border-slate-200 pl-2 sm:pl-4 dark:border-white/10">
                    {children}
                </div>
            )}
        </>
    );
}
