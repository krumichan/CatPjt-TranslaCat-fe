import type { LucideIcon } from "lucide-react";

export type AppNavigationBadge = "new" | "comingSoon";

export interface AppNavigationItem {
    key:
    | "home"
    | "platform"
    | "voice"
    | "content"
    | "cameraTranslation"
    | "screenTranslation"
    | "documentTranslation"
    | "imageTranslation"
    | "friendsTab"
    | "wordbook"
    | "accountBook"
    | "chat"
    | "languageLearning"
    | "listening"
    | "support"
    | "boards";
    href: string;
    labelKey:
    | "home"
    | "platform"
    | "voice"
    | "content"
    | "cameraTranslation"
    | "screenTranslation"
    | "documentTranslation"
    | "imageTranslation"
    | "friendsTab"
    | "wordbook"
    | "accountBook"
    | "chat"
    | "languageLearning"
    | "listening"
    | "support"
    | "boards";
    icon: LucideIcon;
    matchPaths: string[];
    adminOnly?: boolean;
    badge?: AppNavigationBadge;
    disabled?: boolean;
}

export interface AppNavigationSection {
    key: "main" | "services" | "translations";
    labelKey: "main" | "services" | "translations";
    items: AppNavigationItem[];
}
