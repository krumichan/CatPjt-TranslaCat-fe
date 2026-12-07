import { useTranslations } from "next-intl";
import { AUTH_ERROR_MESSAGE_KEYS } from "@/lib/authPolicy";

/** 현재 인증 오류를 번역 가능한 안내로 표시한다. */
export function AuthErrorMessage({ code }: { code: string | null }) {
    const t = useTranslations("Auth");
    if (!code) return null;
    const key = AUTH_ERROR_MESSAGE_KEYS[code] ?? code;
    return (
        <p
            role="alert"
            className="rounded-xl bg-red-50 p-3 text-sm leading-6 text-red-700 dark:bg-red-500/10 dark:text-red-300"
        >
            {t.has(`errors.${key}`) ? t(`errors.${key}`) : t("errors.AUTH_UNAVAILABLE")}
        </p>
    );
}
