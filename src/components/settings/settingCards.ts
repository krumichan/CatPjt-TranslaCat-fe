import React from "react";
import {
    BookOpen,
    Bot,
    ClipboardList,
    GraduationCap,
    Languages,
    MessageCircle,
    Mic,
    Monitor,
    ScanText,
    Settings,
    ShieldCheck,
    WalletCards,
} from "lucide-react";

import { SCREEN_SETTINGS } from "@/features/screen-translation/model";
import { ROUTES } from "@/constants/routes";

export type SettingCard = {
    href: string;
    titleKey: string;
    descriptionKey: string;
    statusKey: string;
    icon: React.ElementType;
    adminOnly?: boolean;
    enabled?: boolean;
};

export const settingCards: SettingCard[] = [
    {
        href: "/settings/general",
        titleKey: "general.title",
        descriptionKey: "general.description",
        statusKey: "status.available",
        icon: Settings,
        enabled: true,
    },
    {
        href: SCREEN_SETTINGS,
        titleKey: "screenTranslation.title",
        descriptionKey: "screenTranslation.description",
        statusKey: "status.available",
        icon: Monitor,
        enabled: true,
    },
    {
        href: "/settings/voice-translation",
        titleKey: "voiceTranslation.title",
        descriptionKey: "voiceTranslation.description",
        statusKey: "status.preparing",
        icon: Mic,
        enabled: false,
    },
    {
        href: "/settings/novel",
        titleKey: "novel.title",
        descriptionKey: "novel.description",
        statusKey: "status.available",
        icon: BookOpen,
        adminOnly: true,
        enabled: true,
    },
    {
        href: "/settings/chat",
        titleKey: "chat.title",
        descriptionKey: "chat.description",
        statusKey: "status.available",
        icon: MessageCircle,
        enabled: true,
    },
    {
        href: "/settings/account-book",
        titleKey: "accountBook.title",
        descriptionKey: "accountBook.description",
        statusKey: "status.preparing",
        icon: WalletCards,
        enabled: false,
    },
    {
        href: ROUTES.BOARD_SETTINGS,
        titleKey: "boards.title",
        descriptionKey: "boards.description",
        statusKey: "status.available",
        icon: ClipboardList,
        adminOnly: true,
        enabled: true,
    },
    {
        href: "/settings/admin/currencies",
        titleKey: "currency.title",
        descriptionKey: "currency.description",
        statusKey: "status.available",
        icon: Languages,
        adminOnly: true,
        enabled: true,
    },
    {
        href: "/settings/admin/language-learning",
        titleKey: "languageLearningAdmin.title",
        descriptionKey: "languageLearningAdmin.description",
        statusKey: "status.available",
        icon: GraduationCap,
        adminOnly: true,
        enabled: true,
    },
    {
        href: "/settings/admin/chat-ai",
        titleKey: "chatAi.title",
        descriptionKey: "chatAi.description",
        statusKey: "status.available",
        icon: Bot,
        adminOnly: true,
        enabled: true,
    },
    {
        href: "/settings/admin/chat-reports",
        titleKey: "chatReports.title",
        descriptionKey: "chatReports.description",
        statusKey: "status.available",
        icon: ShieldCheck,
        adminOnly: true,
        enabled: true,
    },
    {
        href: "/settings/admin/receipt-ai",
        titleKey: "receiptAi.title",
        descriptionKey: "receiptAi.description",
        statusKey: "status.available",
        icon: ScanText,
        adminOnly: true,
        enabled: true,
    },
    {
        href: "/settings/admin",
        titleKey: "admin.title",
        descriptionKey: "admin.description",
        statusKey: "status.preparing",
        icon: ShieldCheck,
        adminOnly: true,
        enabled: false,
    },
    {
        href: "/settings/ai-voice",
        titleKey: "aiVoice.title",
        descriptionKey: "aiVoice.description",
        statusKey: "status.future",
        icon: Bot,
        enabled: false,
    },
];
