import type { AppNavigationItem } from "@/components/navigation/app/appNavigationTypes";
import type { ListeningActiveSession } from "@/types/language-learning/listening";

export const shortcuts = [
    "content", "cameraTranslation", "screenTranslation", "voice", "documentTranslation", "imageTranslation",
    "accountBook", "wordbook", "platform", "languageLearning", "listening",
] as const;

export type Shortcut = typeof shortcuts[number];
export type HomeMode = "resume" | "translate";

export interface HomePreferences {
    motion?: boolean;
    mascot: "white" | "ink";
    mode: HomeMode;
    order: Shortcut[];
    recent: string[];
}

// 사이드바와 홈에서 그림을 공유한다. 바로가기 순서와 권한은 기존 목록이 결정한다.
export const artwork: Record<AppNavigationItem["key"], string> = {
    home: "home",
    chat: "chat",
    friendsTab: "friends",
    boards: "board",
    support: "support",
    content: "doc",
    cameraTranslation: "camera",
    screenTranslation: "comic",
    voice: "voice",
    documentTranslation: "doc",
    imageTranslation: "comic",
    accountBook: "money",
    wordbook: "words",
    platform: "book",
    languageLearning: "lesson",
    listening: "listening",
};

/** 기기 설정은 키만 복원한다. 저장된 값으로 URL이나 접근 권한을 만들지 않는다. */
export function decodeHome(raw: string | null): HomePreferences {
    const defaults: HomePreferences = { mascot: "white", mode: "resume", order: [...shortcuts], recent: [] };
    if (!raw) return defaults;

    try {
        const value = JSON.parse(raw);
        const saved: unknown[] = Array.isArray(value?.order) ? value.order : [];
        const recent: unknown[] = Array.isArray(value?.recent) ? value.recent : [];

        // 이전 버전에서 선택하지 못한 신규 서비스도 기본 순서대로 추가한다.
        return {
            motion: value?.motion !== false,
            mascot: value?.mascot === "ink" ? "ink" : "white",
            mode: value?.mode === "translate" ? "translate" : "resume",
            order: [...new Set([...saved, ...shortcuts].filter(
                (id): id is Shortcut => shortcuts.some((key) => key === id),
            ))],
            recent: [...new Set(recent.filter((id): id is string => typeof id === "string"))].slice(0, 3),
        };
    } catch {
        return defaults;
    }
}

/** 화면에 노출되는 두 항목만 바꿔 권한이 없거나 숨긴 항목의 위치는 보존한다. */
export function swapShortcuts(order: Shortcut[], first: Shortcut, second: Shortcut) {
    return order.map((id) => id === first ? second : id === second ? first : id);
}

/** 만료되거나 완료된 세션은 제외하고 남은 문항 수는 목표가 있을 때만 제공한다. */
export function resumableListening(value: ListeningActiveSession | undefined, now: number) {
    const session = value?.active && value.session;
    if (!session || !Number.isSafeInteger(session.sessionId) || session.sessionId < 1) return null;

    if (session.status !== "READY" && session.status !== "IN_PROGRESS") return null;

    const expiry = Date.parse(session.resumableUntil);
    const left = session.targetItemCount == null ? null : session.targetItemCount - session.completedItemCount;
    if (!(expiry > now) || (left !== null && !(left > 0))) return null;

    return {
        href: `/language-learning/listening/session/${session.sessionId}`,
        expiry, left, completed: session.completedItemCount, total: session.targetItemCount,
    };
}
