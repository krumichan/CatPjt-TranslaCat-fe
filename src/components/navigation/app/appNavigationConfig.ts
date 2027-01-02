import {
    BookOpen,
    Bookmark,
    Camera,
    FileText,
    Images,
    Languages,
    Users,
    ClipboardList,
    GraduationCap,
    Headset,
    Headphones,
    Home,
    MessageCircle,
    Mic,
    Monitor,
    WalletCards,
} from "lucide-react";

import type {
    AppNavigationItem,
    AppNavigationSection,
} from "@/components/navigation/app/appNavigationTypes";
import { ROUTES } from "@/constants/routes";

import { CAMERA_TRANSLATION_PATH, WORDBOOK_PATH } from "@/features/camera-translation/model";
import { CONTENT_ENABLED, CONTENT_PATH } from "@/features/content/model";
import { DOCUMENT_TRANSLATION_PATH } from "@/features/document-translation/model";
import { IMAGE_TRANSLATION_ENABLED, IMAGE_TRANSLATION_PATH } from "@/features/image-translation/model";
import { SCREEN_PATH } from "@/features/screen-translation/model";

const contentItem: AppNavigationItem = {
    key: "content",
    href: CONTENT_PATH,
    labelKey: "content",
    icon: Languages,
    matchPaths: [CONTENT_PATH],
};

const cameraTranslationItem: AppNavigationItem = {
    key: "cameraTranslation",
    href: CAMERA_TRANSLATION_PATH,
    labelKey: "cameraTranslation",
    icon: Camera,
    matchPaths: [CAMERA_TRANSLATION_PATH],
};

const wordbookItem: AppNavigationItem = {
    key: "wordbook",
    href: WORDBOOK_PATH,
    labelKey: "wordbook",
    icon: Bookmark,
    matchPaths: [WORDBOOK_PATH],
};

const listeningItems: AppNavigationItem[] = process.env.NEXT_PUBLIC_LISTENING_ENABLED === "false" ? [] : [{
    key: "listening",
    labelKey: "listening",
    href: "/listening",
    matchPaths: ["/listening"],
    icon: Headphones,
}];

const imageItems: AppNavigationItem[] = IMAGE_TRANSLATION_ENABLED ? [{
    key: "imageTranslation",
    labelKey: "imageTranslation",
    href: IMAGE_TRANSLATION_PATH,
    matchPaths: [IMAGE_TRANSLATION_PATH],
    icon: Images,
}] : [];

export const APP_NAVIGATION_SECTIONS: AppNavigationSection[] = [
    {
        key: "main",
        labelKey: "main",
        items: [
            {
                key: "home",
                href: ROUTES.HOME,
                labelKey: "home",
                icon: Home,
                matchPaths: [ROUTES.HOME],
            },
            {
                key: "chat",
                href: "/chat",
                labelKey: "chat",
                icon: MessageCircle,
                matchPaths: ["/chat"],
            },
            {
                key: "friendsTab",
                href: "/chat?tab=friends",
                labelKey: "friendsTab",
                icon: Users,
                matchPaths: ["/friends"],
            },
            {
                key: "boards",
                href: ROUTES.BOARDS,
                labelKey: "boards",
                icon: ClipboardList,
                matchPaths: [ROUTES.BOARDS],
            },
        ],
    },
    {
        key: "translations",
        labelKey: "translations",
        items: [
            ...(CONTENT_ENABLED ? [contentItem] : []),
            cameraTranslationItem,
            {
                key: "screenTranslation",
                href: SCREEN_PATH,
                labelKey: "screenTranslation",
                icon: Monitor,
                matchPaths: [SCREEN_PATH],
            },
            {
                key: "voice",
                href: ROUTES.VOICE_SELECT,
                labelKey: "voice",
                icon: Mic,
                matchPaths: [ROUTES.VOICE_SELECT],
            },
            {
                key: "documentTranslation",
                href: DOCUMENT_TRANSLATION_PATH,
                labelKey: "documentTranslation",
                icon: FileText,
                matchPaths: [DOCUMENT_TRANSLATION_PATH],
            },
            ...imageItems,
        ],
    },
    {
        key: "services",
        labelKey: "services",
        items: [
            {
                key: "accountBook",
                href: ROUTES.ACCOUNT_BOOKS,
                labelKey: "accountBook",
                icon: WalletCards,
                matchPaths: [ROUTES.ACCOUNT_BOOKS],
            },
            wordbookItem,
            {
                key: "platform",
                href: ROUTES.NOVEL_SELECT,
                labelKey: "platform",
                icon: BookOpen,
                matchPaths: [ROUTES.NOVEL_SELECT],
                adminOnly: true,
            },
            {
                key: "languageLearning",
                href: "/language-learning",
                labelKey: "languageLearning",
                icon: GraduationCap,
                matchPaths: ["/language-learning"],
            },
            ...listeningItems,
            {
                key: "support",
                href: ROUTES.SUPPORT,
                labelKey: "support",
                icon: Headset,
                matchPaths: [ROUTES.SUPPORT],
            },
        ],
    },
];

export const serviceItems = APP_NAVIGATION_SECTIONS.flatMap((section) => section.items);

/** 現在パスが項目の登録パスまたは配下なら true を返す。ホームは完全一致だけを有効とする。 */
export function isNavigationItemActive(
    pathname: string,
    item: AppNavigationItem,
) {
    return item.matchPaths.some((matchPath) => {
        // ルートを先に特別扱いし、どの下位ページでもホームが選択されることを防ぐ。
        if (matchPath === ROUTES.HOME) {
            return pathname === ROUTES.HOME;
        }

        return (
            pathname === matchPath ||
            pathname.startsWith(`${matchPath}/`)
        );
    });
}
