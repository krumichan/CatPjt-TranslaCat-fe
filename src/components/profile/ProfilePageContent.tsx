"use client";

import { useTranslations } from "next-intl";

import ProfileEditForm from "@/components/profile/ProfileEditForm";
import ProfileImageSettings from "@/components/profile/ProfileImageSettings";
import ProfileInfoCard from "@/components/profile/ProfileInfoCard";
import ProfilePageError from "@/components/profile/ProfilePageError";
import ProfilePageSkeleton from "@/components/profile/ProfilePageSkeleton";
import SettingsSubPageHeader from "@/components/settings/SettingsSubPageHeader";
import { useMyProfile } from "@/hooks/profile/useMyProfile";

/** 自分のプロフィールの取得・編集・画像設定を表示する。読込中、取得失敗、正常表示を区別する。 */
export default function ProfilePageContent() {
    const t = useTranslations("Social.profilePage");

    const {
        profile,
        form,
        isLoading,
        isSaving,
        loadErrorCode,
        saveErrorCode,
        validationErrors,
        hasChanges,
        isSaved,
        reload,
        updateField,
        resetForm,
        saveProfile,
        applyImageProfileUpdate,
    } = useMyProfile();


    // プロフィールが揃った場合にだけ編集フォームを作り、画像更新も取得元の状態へ反映する。
    return (
        <main className="tc-workspace b-profile-page space-y-6">
            <SettingsSubPageHeader
                eyebrow={t("eyebrow")}
                title={t("title")}
                description={t("description")}
                guideTopic="settings/profile"
            />

            {isLoading && <ProfilePageSkeleton />}

            {!isLoading && loadErrorCode && (
                <ProfilePageError
                    title={t("messages.loadFailedTitle")}
                    description={t(
                        "messages.loadFailedDescription",
                    )}
                    retryLabel={t("actions.reload")}
                    onRetry={reload}
                />
            )}

            {!isLoading && !loadErrorCode && profile && (
                <>
                    <div className="b-profile-grid">

                        <ProfileEditForm
                            form={form}
                            profile={profile}
                            isSaving={isSaving}
                            saveErrorCode={saveErrorCode}
                            validationErrors={validationErrors}
                            hasChanges={hasChanges}
                            isSaved={isSaved}
                            onChange={updateField}
                            onReset={resetForm}
                            onSave={saveProfile}
                        />
                        <aside className="grid min-w-0 gap-4">
                            <ProfileInfoCard profile={profile} />
                            <ProfileImageSettings profile={profile} onProfileChange={applyImageProfileUpdate} />
                        </aside>
                    </div>
                </>
            )}
        </main>
    );
}
