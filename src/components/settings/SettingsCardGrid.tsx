import SettingsCard from "@/components/settings/SettingsCard";
import { SettingCard } from "@/components/settings/settingCards";

type SettingsCardGridProps = {
    cards: SettingCard[];
};

/** 현재 권한에 허용된 설정을 한 열 목록으로 표시한다. */
export default function SettingsCardGrid({ cards }: SettingsCardGridProps) {
    return (
        <section className="tc-panel b-settings-list">
            {cards.map((card) => (
                <SettingsCard key={card.href} card={card} />
            ))}
        </section>
    );
}
