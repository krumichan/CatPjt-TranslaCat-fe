import { useTranslations } from "next-intl";
import { AuthField } from "./AuthField";

/** 비밀번호와 확인 입력을 표시하고 변경은 호출자가 소유한 상태로 전달한다. */
export function PasswordFields({ password, confirmation, onPassword, onConfirmation, disabled }: {
    password: string;
    confirmation: string;
    onPassword: (value: string) => void;
    onConfirmation: (value: string) => void;
    disabled?: boolean;
}) {
    const t = useTranslations("Auth");
    return (
        <>
            <AuthField
                id="new-password"
                label={t("password")}
                hint={t("passwordHint")}
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                maxLength={72}
                value={password}
                onChange={(e) => onPassword(e.target.value)}
                disabled={disabled}
            />
            <AuthField
                id="confirm-password"
                label={t("confirmPassword")}
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                maxLength={72}
                value={confirmation}
                onChange={(e) => onConfirmation(e.target.value)}
                disabled={disabled}
            />
        </>
    );
}
