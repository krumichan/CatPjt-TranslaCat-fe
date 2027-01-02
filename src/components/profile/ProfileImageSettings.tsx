"use client";

import { useState } from "react";
import { Surface } from "@/components/common/Surface";
import { useTranslations } from "next-intl";

import { GuideHelpLink } from "@/components/common/GuideHelpLink";
import ProfileImageSlotCard from "@/components/profile/ProfileImageSlotCard";
import { useProfileImageSlot } from "@/hooks/profile/useProfileImageSlot";
import type { UserProfile } from "@/types/social";

interface ProfileImageSettingsProps {
    profile: UserProfile;
    onProfileChange: (profile: UserProfile) => void;
}

/** プロフィール画像と背景画像を別々に編集する。サーバーが返したプロフィールの更新は同じ親コールバックへ渡す。 */
export default function ProfileImageSettings({
    profile,
    onProfileChange,
}: ProfileImageSettingsProps) {
    const [editing, setEditing] = useState(false);
    const nav = useTranslations("Navigation.panel");
    const t = useTranslations("Social.profilePage.image");

    // 選択と通信の状態を画像の種類ごとに作り、一方のプレビューや処理中表示をもう一方と共有しない。
    const profileSlot = useProfileImageSlot({
        kind: "profile",
        onProfileChange,
    });

    const backgroundSlot = useProfileImageSlot({
        kind: "background",
        onProfileChange,
    });

    const busy = profileSlot.isUploading || profileSlot.isDeleting || backgroundSlot.isUploading || backgroundSlot.isDeleting;

    return (
        <section className="rounded-4xl border border-slate-200 bg-white/90 p-6 shadow-sm dark:border-white/10 dark:bg-slate-950/70">
            <div>
                <p className="text-xs font-bold uppercase tracking-[0.3em] text-orange-500">
                    {t("eyebrow")}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-1">
                    <h2 className="text-2xl font-black text-slate-900 dark:text-white">
                        {t("title")}
                    </h2>
                    <GuideHelpLink topic="settings/images" />
                </div>
                <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-300">
                    {t("description")}
                </p>
            </div>

            <button type="button" className="tc-btn mt-4" onClick={() => setEditing(true)}>
                {nav("images")}
            </button>
            {editing && <Surface title={nav("images")} className="b-admin-edit b-image-slots" busy={busy}
                onDismiss={() => { if (!busy) setEditing(false); }}>
                <div className="grid gap-4">
                    <ProfileImageSlotCard
                        kind="profile"
                        currentUrl={profile.profileImageUrl}
                        slot={profileSlot}
                    />
                    <ProfileImageSlotCard
                        kind="background"
                        currentUrl={profile.profileBackgroundImageUrl}
                        slot={backgroundSlot}
                    />
                </div>
            </Surface>}
        </section>
    );
}
