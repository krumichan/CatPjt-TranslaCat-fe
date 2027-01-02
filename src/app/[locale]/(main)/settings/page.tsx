"use client";

import { useMemo } from "react";
import { useSession } from "next-auth/react";

import AccountInfoCard from "@/components/settings/AccountInfoCard";
import SettingsCardGrid from "@/components/settings/SettingsCardGrid";
import SettingsHeader from "@/components/settings/SettingsHeader";
import { settingCards } from "@/components/settings/settingCards";

/** 사용 가능한 설정만 현재 권한에 따라 표시한다. */
export default function SettingsPage() {
    const { data: session } = useSession();

    const isAdmin = session?.user?.role === "ADMIN";

    const visibleCards = useMemo(
        () => settingCards.filter((card) => card.enabled && (!card.adminOnly || isAdmin)),
        [isAdmin],
    );

    return (
        <div className="tc-workspace flex flex-col gap-4">
            <SettingsHeader />

            <div className="b-settings">
            <AccountInfoCard
                name={session?.user?.name}
                email={session?.user?.email}
                publicId={session?.user?.publicId}
            />

            <SettingsCardGrid cards={visibleCards} />
            </div>
        </div>
    );
}
