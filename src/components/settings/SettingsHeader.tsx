import { ServiceHeading } from "@/components/service-select/ServiceHeading";
import { useTranslations } from "next-intl";

import { GuideHelpLink } from "@/components/common/GuideHelpLink";

/** 設定トップの見出し、説明と共通ヘルプへのリンクを表示する。 */
export default function SettingsHeader() {
    const t = useTranslations("Settings");

    return (
        <ServiceHeading art="tm-user" title={t("title")} description={t("description")}>
            <GuideHelpLink topic="settings" variant="text" />
        </ServiceHeading>
    );
}
