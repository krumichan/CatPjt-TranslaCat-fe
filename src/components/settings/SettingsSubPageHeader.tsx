import { ServiceHeading } from "@/components/service-select/ServiceHeading";
import SettingsBackButton from "@/components/settings/SettingsBackButton";
import { GuideHelpLink, type GuideTopic } from "@/components/common/GuideHelpLink";

type SettingsSubPageHeaderProps = {
    eyebrow: string;
    title: string;
    description: string;
    backVariant?: "default" | "ghost" | "icon";
    guideTopic?: GuideTopic;
};

/** 設定詳細の見出しと戻る操作を表示する。ヘルプの項目が指定された場合だけリンクを追加する。 */
export default function SettingsSubPageHeader({
    eyebrow,
    title,
    description,
    backVariant = "default",
    guideTopic,
}: SettingsSubPageHeaderProps) {
    return (
        <section className="space-y-3">
            <SettingsBackButton variant={backVariant} />
            <ServiceHeading title={title} description={description}
                art={guideTopic?.includes("admin") ? "tm-admin" : "tm-user"}>
                <span className="text-xs font-bold">{eyebrow}</span>
                {guideTopic && <GuideHelpLink topic={guideTopic} variant="text" />}
            </ServiceHeading>
        </section>
    );
}
