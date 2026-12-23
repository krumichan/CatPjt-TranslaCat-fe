import { useEffect, useState } from "react";
import { loadBroadcasts, type Broadcast, type Edition } from "./broadcast";

const empty: Broadcast[] = [];

/** 공개 목록과 관리자 목록의 장애를 격리하고 권한이 없는 판은 요청하지 않는다. */
export function useCatalog(edition: Edition, enabled: boolean) {
    const [attempt, refresh] = useState(0);
    const [result, setResult] = useState<{ episodes?: Broadcast[]; failed?: boolean }>({});

    useEffect(() => {
        if (!enabled) return;
        const controller = new AbortController();
        loadBroadcasts(edition, controller.signal).then((episodes) => {
            if (!controller.signal.aborted) setResult({ episodes });
        }).catch(() => {
            if (!controller.signal.aborted) setResult({ failed: true });
        });
        return () => controller.abort();
    }, [edition, enabled, attempt]);

    return {
        episodes: enabled ? result.episodes ?? empty : empty,
        failed: !!result.failed,
        pending: enabled && !result.episodes && !result.failed,
        retry: () => {
            setResult({});
            refresh((n) => n + 1);
        },
    };
}
