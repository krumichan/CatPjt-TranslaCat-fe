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
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 pt-20 pb-10 sm:px-6 lg:px-8">
            <SettingsHeader />

            <AccountInfoCard
                name={session?.user?.name}
                email={session?.user?.email}
                publicId={session?.user?.publicId}
            />

            <SettingsCardGrid cards={visibleCards} />
        </div>
    );
}
