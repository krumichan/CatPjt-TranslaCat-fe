import { signIn } from "next-auth/react";
import { UserRound } from "lucide-react";
import { useLocale } from "next-intl";
import { useState } from "react";

import { identityRequest, identityErrorCode } from "@/services/identityClient";
import { AuthErrorMessage } from "@/components/auth/AuthFormParts";

export default function GoogleLoginButton({ label }: { label: string }) {
    const locale = useLocale();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const login = async () => {
        setBusy(true);
        setError(null);
        try {
            // 취소한 연결 시도의 callback이 일반 로그인으로 해석되지 않도록 먼저 정리한다.
            await identityRequest("/api/account/google/cancel", {});
            await signIn("google", { callbackUrl: `/${locale}` });
        } catch (error) {
            setError(identityErrorCode(error));
            setBusy(false);
        }
    };

    return (
        <div className="flex flex-col items-center gap-3">
            <button
                type="button"
                disabled={busy}
                onClick={() => void login()}
                aria-label={label}
                className="tc-btn b-google"
            >
                <UserRound size={16} aria-hidden />
                {label}
            </button>
            <AuthErrorMessage code={error} />
        </div>
    );
}
