import type { LucideIcon } from "lucide-react";

export type AppNavigationBadge = "new" | "comingSoon";

export interface AppNavigationItem {
    key:
    | "home"
    | "platform"
    | "voice"
    | "cameraTranslation"
    | "wordbook"
    | "documentTranslation"
    | "accountBook"
    | "chat"
    | "languageLearning"
    | "support"
    | "boards";
    href: string;
    labelKey:
    | "home"
    | "platform"
    | "voice"
    | "cameraTranslation"
    | "wordbook"
    | "documentTranslation"
    | "accountBook"
    | "chat"
    | "languageLearning"
    | "support"
    | "boards";
    icon: LucideIcon;
    matchPaths: string[];
    adminOnly?: boolean;
    badge?: AppNavigationBadge;
    disabled?: boolean;
}

export interface AppNavigationSection {
    key: "main" | "services";
    labelKey: "main" | "services";
    items: AppNavigationItem[];
}
