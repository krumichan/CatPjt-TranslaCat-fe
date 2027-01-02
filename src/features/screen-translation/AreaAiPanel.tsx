import { RefreshCw, Sparkles } from "lucide-react";

import type { Text } from "./messages";
import { button, muted, panel, primary } from "./styles";
import type { useAreaAi } from "./useAreaAi";

type Props = {
    ai: ReturnType<typeof useAreaAi>;
    settings: boolean;
    paused: boolean;
    text: Text;
};

/** 설정은 사용량만 보여 준다. 자동 전송 동의는 공유 중인 선택 영역에서만 받을 수 있다. */
export function AreaAiPanel({ ai, settings, paused, text }: Props) {
    const { usage, pending, enabled, exhausted, issue } = ai;
    return (
        <section className={panel + " space-y-3"} aria-label={text("aiTitle")}>
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 font-bold">
                    <Sparkles size={17} className="text-teal-600" />{text("aiTitle")}
                </h2>
                <div className="flex flex-wrap gap-2">
                    <button type="button" className={button} disabled={pending} onClick={ai.reload}>
                        <RefreshCw size={14} />{text("aiRefresh")}
                    </button>
                    {!settings && <button type="button" aria-pressed={enabled} className={enabled ? button : primary}
                        disabled={!enabled && (!usage?.enabled || !!exhausted || paused)} onClick={ai.toggle}>
                        {text(enabled ? "aiOff" : "aiOn")}
                    </button>}
                </div>
            </div>
            <p className={muted}>{text("aiNotice")}</p>
            {usage?.enabled && (
                <div className="space-y-1 rounded-xl bg-slate-50 p-3 text-sm tabular-nums dark:bg-slate-900">
                    <div className="flex flex-wrap justify-between gap-x-5 gap-y-1">
                        <strong>{usage.month} · {text("aiChars")} {usage.used.toLocaleString()}
                            {!usage.unlimited && " / " + usage.characterLimit.toLocaleString()}
                        </strong>
                        <span>{text("aiRequests")} {usage.attempts.toLocaleString()}
                            {!usage.unlimited && " / " + usage.requestLimit.toLocaleString()}
                        </span>
                    </div>
                    {!usage.unlimited && <progress className="h-2 w-full accent-teal-600" aria-label={text("aiChars")}
                        max={usage.characterLimit} value={usage.used + usage.reserved} />}
                    <p className={muted}>
                        {usage.unlimited ? text("aiUnlimited") : text("aiLeft") + " " + usage.remaining.toLocaleString()}
                        {usage.reserved > 0 && " · " + text("aiReserved") + " " + usage.reserved.toLocaleString()}
                        {" · "}{text("aiReset")}
                    </p>
                </div>
            )}
            <div role="status" className={muted}>
                {issue ? <span className="text-amber-700 dark:text-amber-300">{text(issue)}</span>
                    : !usage ? text("aiChecking")
                    : !usage.enabled ? text("aiDisabled")
                    : exhausted ? text("aiLimit")
                    : pending ? text("aiPending")
                    : enabled ? text(paused ? "paused" : "aiLive") : null}
            </div>
        </section>
    );
}
