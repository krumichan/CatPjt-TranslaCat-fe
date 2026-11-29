"use client";

import {
    ArrowRight,
    BookOpen,
    BookOpenText,
    Bookmark,
    Camera,
    ClipboardList,
    FileText,
    GraduationCap,
    Headset,
    Images,
    MessageCircle,
    Mic,
    WalletCards,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useSession } from "next-auth/react";

import { cn } from "@/lib/utils";
import { Link } from "@/navigation";
import { ROUTES } from "@/constants/routes";
import { getCameraCopy } from "@/features/camera-translation/messages";
import { CAMERA_TRANSLATION_PATH, WORDBOOK_PATH } from "@/features/camera-translation/model";
import { getDocumentTranslationCopy } from "@/features/document-translation/messages";
import { DOCUMENT_TRANSLATION_PATH } from "@/features/document-translation/model";
import { getImageTranslationMessages } from "@/features/image-translation/messages";
import { IMAGE_TRANSLATION_ENABLED, IMAGE_TRANSLATION_PATH } from "@/features/image-translation/model";

const SERVICE_CARD_STYLE = cn(
    "tc-service-accent tc-service-card group flex min-h-48 flex-col rounded-2xl",
    "border border-slate-200 bg-white/95 p-5 shadow-sm transition duration-200",
    "hover:-translate-y-1 hover:shadow-lg focus-visible:shadow-lg",
    "dark:border-slate-700 dark:bg-slate-900 dark:hover:shadow-black/20",
);

/** ホームにサービスへの入口を表示し、管理者専用サービスは権限に応じて表示する。 */
export function ServiceSelectPage() {
    // 表示言語とセッションを各サービスのリンクと表示条件に反映する。
    const t = useTranslations("ServiceSelect");
    const locale = useLocale();
    const documentCopy = getDocumentTranslationCopy(locale);
    const guideLocale = locale === "learning" ? "ja" : locale;
    const { data: session } = useSession();
    const isAdmin = session?.user?.role === "ADMIN";
    const imageTranslation = getImageTranslationMessages(locale);
    const camera = getCameraCopy(locale);

    // ホームのカードはナビゲーションと共通のサービス識別子・アクセント色を使う。
    const services = [
        {
            id: "novel",
            title: t("novelTitle"),
            description: t("novelDesc"),
            icon: BookOpen,
            href: ROUTES.NOVEL_SELECT,
            serviceKey: "platform",
        },
        {
            id: "voice",
            title: t("voiceTitle"),
            description: t("voiceDesc"),
            icon: Mic,
            href: ROUTES.VOICE_SELECT,
            serviceKey: "voice",
        },
        {
            id: "imageTranslation",
            title: imageTranslation.title,
            description: imageTranslation.description,
            icon: Images,
            href: IMAGE_TRANSLATION_PATH,
            serviceKey: "platform",
        },
        {
            id: "cameraTranslation",
            title: camera.cameraTitle,
            description: camera.cameraDescription,
            icon: Camera,
            href: CAMERA_TRANSLATION_PATH,
            serviceKey: "platform",
        },
        {
            id: "wordbook",
            title: camera.wordbookTitle,
            description: camera.wordbookDescription,
            icon: Bookmark,
            href: WORDBOOK_PATH,
            serviceKey: "languageLearning",
        },
        {
            id: "documentTranslation",
            title: documentCopy.title,
            description: documentCopy.description,
            icon: FileText,
            href: DOCUMENT_TRANSLATION_PATH,
            serviceKey: "documentTranslation",
        },
        {
            id: "accountBook",
            title: t("accountBookTitle"),
            description: t("accountBookDesc"),
            icon: WalletCards,
            href: ROUTES.ACCOUNT_BOOKS,
            serviceKey: "accountBook",
        },
        {
            id: "chat",
            title: t("chatTitle"),
            description: t("chatDesc"),
            icon: MessageCircle,
            href: "/chat",
            serviceKey: "chat",
        },
        {
            id: "languageLearning",
            title: t("languageLearningTitle"),
            description: t("languageLearningDesc"),
            icon: GraduationCap,
            href: "/language-learning",
            serviceKey: "languageLearning",
        },
        {
            id: "boards",
            title: t("boardsTitle"),
            description: t("boardsDesc"),
            icon: ClipboardList,
            href: ROUTES.BOARDS,
            serviceKey: "boards",
        },
        {
            id: "support",
            title: t("supportTitle"),
            description: t("supportDesc"),
            icon: Headset,
            href: ROUTES.SUPPORT,
            serviceKey: "support",
        },
    ] as const;

    const visibleServices = services.filter((service) => {
        if (service.id === "novel") return isAdmin;
        if (service.id === "imageTranslation") return IMAGE_TRANSLATION_ENABLED;
        return true;
    });

    return (
        <main
            className={cn(
                "mx-auto min-h-screen w-full max-w-7xl px-5 pb-12 pt-25",
                "sm:px-8 lg:pt-29",
            )}
        >
            <div className="mb-8 max-w-2xl">
                <p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-blue-600 dark:text-blue-400">
                    TranslaCat
                </p>
                <h1 className="text-3xl font-black tracking-tight text-slate-900 dark:text-slate-100 sm:text-4xl">
                    {t("title")}
                </h1>
                <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-300">
                    {t("description")}
                </p>
                <Link
                    href="/guides"
                    locale={guideLocale}
                    data-testid="service-guide-link"
                    className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-lg text-sm font-bold text-blue-600 transition hover:text-blue-500 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-500 dark:text-blue-400"
                >
                    <BookOpenText className="h-4 w-4" aria-hidden="true" />
                    {t("guideLink")}
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
            </div>

            <div
                className={cn(
                    "grid w-full grid-cols-1 gap-4 sm:grid-cols-2",
                    "xl:grid-cols-3",
                )}
            >
                {visibleServices.map((service) => {
                    const Icon = service.icon;

                    return (
                        <Link
                            key={service.id}
                            href={service.href}
                            data-testid={`service-card-${service.id}`}
                            data-service={service.serviceKey}
                            className={SERVICE_CARD_STYLE}
                        >
                            <div
                                className="tc-service-icon-wrap mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl"
                            >
                                <Icon
                                    className="tc-service-icon h-6 w-6"
                                    aria-hidden="true"
                                />
                            </div>

                            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                                {service.title}
                            </h2>

                            <p className="mt-2 text-sm leading-5 text-slate-600 dark:text-slate-300">
                                {service.description}
                            </p>

                            <div className="tc-service-action mt-auto flex items-center pt-5 text-sm font-bold">
                                {t("start")}
                                <ArrowRight
                                    className="ml-2 h-4 w-4 transition-transform duration-200 group-hover:translate-x-1"
                                    aria-hidden="true"
                                />
                            </div>
                        </Link>
                    );
                })}
            </div>
        </main>
    );
}
