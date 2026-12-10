import {
    BookOpen,
    Bookmark,
    Camera,
    ClipboardList,
    GraduationCap,
    Headset,
    Home,
    MessageCircle,
    Mic,
    WalletCards,
} from "lucide-react";

import type {
    AppNavigationItem,
    AppNavigationSection,
} from "@/components/navigation/app/appNavigationTypes";
import { ROUTES } from "@/constants/routes";

import { CAMERA_TRANSLATION_PATH, WORDBOOK_PATH } from "@/features/camera-translation/model";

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
        ],
    },
    {
        key: "services",
        labelKey: "services",
        items: [
            {
                key: "platform",
                href: ROUTES.NOVEL_SELECT,
                labelKey: "platform",
                icon: BookOpen,
                matchPaths: [ROUTES.NOVEL_SELECT],
                adminOnly: true,
            },
            {
                key: "voice",
                href: ROUTES.VOICE_SELECT,
                labelKey: "voice",
                icon: Mic,
                matchPaths: [ROUTES.VOICE_SELECT],
            },
            cameraTranslationItem,
            wordbookItem,
            {
                key: "accountBook",
                href: ROUTES.ACCOUNT_BOOKS,
                labelKey: "accountBook",
                icon: WalletCards,
                matchPaths: [ROUTES.ACCOUNT_BOOKS],
            },
            {
                key: "chat",
                href: "/chat",
                labelKey: "chat",
                icon: MessageCircle,
                matchPaths: ["/chat", "/friends"],
            },
            {
                key: "languageLearning",
                href: "/language-learning",
                labelKey: "languageLearning",
                icon: GraduationCap,
                matchPaths: ["/language-learning"],
            },
            {
                key: "boards",
                href: ROUTES.BOARDS,
                labelKey: "boards",
                icon: ClipboardList,
                matchPaths: [ROUTES.BOARDS],
            },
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
