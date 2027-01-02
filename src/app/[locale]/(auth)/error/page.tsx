"use client";

import { AuthPageFrame } from "@/components/auth/AuthPageFrame";
import { Link } from "@/navigation";
import { ArrowLeft, RotateCw } from "lucide-react";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";

/** 認証失敗の種類に合わせて再試行とホームへの導線を表示する。 */
export default function AuthErrorPage() {
    const t = useTranslations("Auth.failure");
    const error = useSearchParams().get("error");
    const message = error === "AccessDenied" ? t("denied")
        : error === "Verification" ? t("verification") : t("generic");

    return (
        <AuthPageFrame title={t("title")} description={message}>
            <div className="flex flex-wrap justify-end gap-2">
                <Link className="tc-btn" href="/"><ArrowLeft size={16} />{t("home")}</Link>
                <Link className="tc-btn tc-fill" href="/login"><RotateCw size={16} />{t("retry")}</Link>
            </div>
        </AuthPageFrame>
    );
}
