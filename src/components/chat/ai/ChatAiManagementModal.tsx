"use client";

import { ChatAiAvatar } from "@/components/chat/ai/ChatAiAvatar";
import { ChatAiImagePicker } from "@/components/chat/ai/ChatAiImagePicker";
import { ChatAiPolicyNotice } from "@/components/chat/ai/ChatAiPolicyNotice";
import { ChatAiSettingToggle } from "@/components/chat/ai/ChatAiSettingToggle";
import { ChatAiTextField } from "@/components/chat/ai/ChatAiTextField";
import ConfirmModal from "@/components/common/ConfirmModal";
import FeedbackMessage from "@/components/common/FeedbackMessage";
import { GuideHelpLink } from "@/components/common/GuideHelpLink";
import { useLanguageOptions } from "@/hooks/useLanguageOptions";
import type { ChatAiManagementController } from "@/hooks/chat/useChatAiManagement";
import type { ChatAiDisclosureType, ChatAiMentionPermission, ChatRoomType } from "@/types/chat";
import { Bot, Edit3, EyeOff, Loader2, Plus, RefreshCw, Save, Trash2, X } from "lucide-react";
import { useTranslations } from "next-intl";
import type { RefObject } from "react";
import { createPortal } from "react-dom";

interface ChatAiManagementModalProps {
    isOpen: boolean;
    roomType: ChatRoomType;
    canManage: boolean;
    modalRef: RefObject<HTMLElement | null>;
    controller: ChatAiManagementController;
    onClose: () => void;
}

/** AI ポリシーとメンバーを管理するダイアログを表示する。呼び出し元が権限と状態を渡し、変更・再取得はコントローラーへ委譲する。 */
export function ChatAiManagementModal({
    isOpen,
    roomType,
    canManage,
    modalRef,
    controller,
    onClose,
}: ChatAiManagementModalProps) {
    const t = useTranslations("ChatAi.management");

    // 設定・メンバー・編集操作を一つの状態から取得し、保存中の制約も同じ情報で表示する。
    const {
        members,
        currentCount,
        maxCount,
        canAdd,
        setting,
        isLoading,
        isLoadError,
        editor,
        form,
        savingMember,
        savingSettings,
        actionError,
        deleteTarget,
        profilePreview,
        backgroundPreview,
        openCreate,
        openEdit,
        closeEditor,
        updateFormField,
        changeFile,
        removeImage,
        restoreImage,
        saveMember,
        openDeleteDialog,
        closeDeleteDialog,
        deleteMember,
        updateSetting,
        reloadAll,
    } = controller;

    // 既存プロフィールの言語も候補に残す。フックの呼び出しは閉じた場合の return より前に置く。
    const languageOptions = useLanguageOptions([form.originalLanguageCode]);

    if (!isOpen || typeof document === "undefined") return null;

    // ブラウザーで開いたときだけポータルを作る。削除確認も同じダイアログの操作状態に従う。
    return createPortal(
        <>
            <div
                data-testid="chat-ai-management-overlay"
                className="fixed inset-0 z-1200 flex items-center justify-center bg-slate-950/65 px-3 py-5 backdrop-blur-sm sm:px-5"
                onMouseDown={() => {
                    // 背景クリックでも設定・メンバーの保存が終わるまでは閉じない。
                    if (!savingMember && !savingSettings) onClose();
                }}
            >
                <section
                    ref={modalRef}
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="chat-ai-management-title"
                    data-testid="chat-ai-management-modal"
                    className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-4xl border border-slate-200 bg-white shadow-2xl dark:border-white/10 dark:bg-slate-950"
                    onMouseDown={(event) => event.stopPropagation()}
                >
                    <header className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4 dark:border-white/10 sm:px-6">
                        <div>
                            <p className="text-xs font-black uppercase tracking-[0.2em] text-violet-500">
                                {t("eyebrow")}
                            </p>
                            <div className="mt-1 flex flex-wrap items-center gap-1">
                                <h2
                                    id="chat-ai-management-title"
                                    className="text-xl font-black text-slate-950 dark:text-white sm:text-2xl"
                                >
                                    {canManage ? t("title.manage") : t("title.view")}
                                </h2>
                                <GuideHelpLink topic="chat/ai-members" />
                            </div>
                            <p className="mt-1 text-sm text-slate-500 dark:text-slate-300">
                                {t("description", { roomType })}
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={savingMember || savingSettings}
                            aria-label={t("close")}
                            className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 dark:hover:bg-white/10 dark:hover:text-white"
                        >
                            <X className="h-5 w-5" aria-hidden="true" />
                        </button>
                    </header>

                    <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-6">
                        {isLoading ? (
                            <div className="flex min-h-64 items-center justify-center gap-2 text-sm font-bold text-slate-500">
                                <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                                {t("loading")}
                            </div>
                        ) : isLoadError || !setting ? (
                            <div className="flex min-h-64 flex-col items-center justify-center text-center">
                                <p className="font-black text-rose-500">{t("errors.loadFailed")}</p>
                                <button
                                    type="button"
                                    onClick={() => void reloadAll()}
                                    className="mt-4 inline-flex items-center gap-2 rounded-2xl border border-slate-200 px-4 py-2.5 text-sm font-black text-slate-600 dark:border-white/10 dark:text-slate-200"
                                >
                                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                                    {t("retry")}
                                </button>
                            </div>
                        ) : (
                            <div className="space-y-6">
                                {actionError && (
                                    <FeedbackMessage variant="error">{actionError}</FeedbackMessage>
                                )}

                                <section className="rounded-3xl border border-slate-200 bg-slate-50/70 p-4 dark:border-white/10 dark:bg-white/5 sm:p-5">
                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                        <div>
                                            <h3 className="text-lg font-black text-slate-950 dark:text-white">
                                                {t("policy.title")}
                                            </h3>
                                            <p className="mt-1 text-sm text-slate-500 dark:text-slate-300">
                                                {canManage ? t("policy.manageHelp") : t("policy.readOnlyHelp")}
                                            </p>
                                        </div>
                                        {savingSettings && (
                                            <span className="inline-flex items-center gap-1 text-xs font-bold text-violet-500">
                                                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                                {t("policy.saving")}
                                            </span>
                                        )}
                                    </div>

                                    <div className="mt-4">
                                        <ChatAiPolicyNotice
                                            disclosureType={setting.disclosureType}
                                            aiEnabled={setting.aiEnabled}
                                        />
                                    </div>

                                    <div className="mt-4 grid gap-4 md:grid-cols-2">
                                        <label className="text-sm font-bold text-slate-700 dark:text-slate-200">
                                            {t("policy.disclosure")}
                                            <select
                                                data-testid="chat-ai-disclosure-select"
                                                value={setting.disclosureType}
                                                disabled={!canManage}
                                                onChange={(event) =>
                                                    void updateSetting({
                                                        disclosureType: event.target.value as ChatAiDisclosureType,
                                                    })
                                                }
                                                className="mt-2 w-full rounded-2xl border border-slate-200 bg-white px-3 py-3 text-sm outline-none focus:border-violet-400 disabled:opacity-60 dark:border-white/10 dark:bg-slate-900"
                                            >
                                                <option value="PUBLIC">{t("policy.disclosureOptions.PUBLIC")}</option>
                                                <option value="PRIVATE">{t("policy.disclosureOptions.PRIVATE")}</option>
                                            </select>
                                        </label>

                                        <label className="text-sm font-bold text-slate-700 dark:text-slate-200">
                                            {t("policy.mentionPermission")}
                                            <select
                                                data-testid="chat-ai-mention-permission-select"
                                                value={setting.mentionPermission}
                                                disabled={!canManage}
                                                onChange={(event) =>
                                                    void updateSetting({
                                                        mentionPermission: event.target.value as ChatAiMentionPermission,
                                                    })
                                                }
                                                className="mt-2 w-full rounded-2xl border border-slate-200 bg-white px-3 py-3 text-sm outline-none focus:border-violet-400 disabled:opacity-60 dark:border-white/10 dark:bg-slate-900"
                                            >
                                                <option value="ALL_MEMBERS">{t("policy.mentionOptions.ALL_MEMBERS")}</option>
                                                <option value="OWNER_ADMIN_ONLY">{t("policy.mentionOptions.OWNER_ADMIN_ONLY")}</option>
                                            </select>
                                        </label>
                                    </div>

                                    <div className="mt-4 grid gap-3 md:grid-cols-2">
                                        <ChatAiSettingToggle
                                            label={t("policy.conversation.title")}
                                            description={t("policy.conversation.description")}
                                            checked={setting.conversationEnabled}
                                            disabled={!canManage}
                                            testId="chat-ai-conversation-toggle"
                                            onChange={(checked) => void updateSetting({ conversationEnabled: checked })}
                                        />
                                        <ChatAiSettingToggle
                                            label={t("policy.revival.title")}
                                            description={t("policy.revival.description")}
                                            checked={setting.revivalEnabled}
                                            disabled={!canManage}
                                            testId="chat-ai-revival-toggle"
                                            onChange={(checked) => void updateSetting({ revivalEnabled: checked })}
                                        />
                                    </div>
                                </section>

                                <section>
                                    <div className="flex flex-wrap items-end justify-between gap-3">
                                        <div>
                                            <h3 className="text-lg font-black text-slate-950 dark:text-white">
                                                {t("members.title")}
                                            </h3>
                                            <p className="mt-1 text-sm text-slate-500 dark:text-slate-300">
                                                {t("members.count", { current: currentCount, max: maxCount })}
                                            </p>
                                        </div>
                                        {canManage && (
                                            <button
                                                type="button"
                                                data-testid="chat-ai-add-member"
                                                onClick={openCreate}
                                                disabled={!canAdd || savingMember}
                                                className="inline-flex items-center gap-2 rounded-2xl bg-violet-600 px-4 py-2.5 text-sm font-black text-white transition hover:bg-violet-700 disabled:cursor-not-allowed disabled:bg-slate-300 dark:disabled:bg-slate-700"
                                            >
                                                <Plus className="h-4 w-4" aria-hidden="true" />
                                                {canAdd ? t("members.add") : t("members.maxReached")}
                                            </button>
                                        )}
                                    </div>

                                    {editor && canManage && (
                                        <div
                                            data-testid="chat-ai-member-editor"
                                            className="mt-4 rounded-3xl border border-violet-200 bg-violet-50/60 p-4 dark:border-violet-400/20 dark:bg-violet-500/5 sm:p-5"
                                        >
                                            <div className="flex items-start justify-between gap-3">
                                                <div>
                                                    <h4 className="font-black text-slate-900 dark:text-white">
                                                        {t(`editor.${editor.mode}.title`)}
                                                    </h4>
                                                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-300">
                                                        {t(`editor.${editor.mode}.description`)}
                                                    </p>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={closeEditor}
                                                    disabled={savingMember}
                                                    aria-label={t("editor.close")}
                                                    className="rounded-xl p-2 text-slate-400 hover:bg-white dark:hover:bg-white/10"
                                                >
                                                    <X className="h-4 w-4" aria-hidden="true" />
                                                </button>
                                            </div>

                                            <div className="mt-4 grid gap-4 md:grid-cols-2">
                                                <ChatAiTextField
                                                    label={t("editor.nickname")}
                                                    value={form.nickname}
                                                    maxLength={50}
                                                    testId="chat-ai-nickname-input"
                                                    onChange={(value) => updateFormField("nickname", value)}
                                                />
                                                <label className="text-sm font-bold text-slate-700 dark:text-slate-200">
                                                    {t("editor.language")}
                                                    <select
                                                        data-testid="chat-ai-language-select"
                                                        value={form.originalLanguageCode}
                                                        onChange={(event) => updateFormField("originalLanguageCode", event.target.value)}
                                                        disabled={savingMember}
                                                        className="mt-2 w-full rounded-2xl border border-slate-200 bg-white px-3 py-3 text-sm outline-none focus:border-violet-400 dark:border-white/10 dark:bg-slate-900"
                                                    >
                                                        {languageOptions.map((option) => (
                                                            <option key={option.code} value={option.code}>
                                                                {option.label}
                                                            </option>
                                                        ))}
                                                    </select>
                                                </label>
                                            </div>

                                            <label className="mt-4 block text-sm font-bold text-slate-700 dark:text-slate-200">
                                                {t("editor.bio")}
                                                <textarea
                                                    data-testid="chat-ai-bio-input"
                                                    value={form.bio}
                                                    maxLength={200}
                                                    disabled={savingMember}
                                                    onChange={(event) => updateFormField("bio", event.target.value)}
                                                    className="mt-2 min-h-20 w-full resize-y rounded-2xl border border-slate-200 bg-white px-3 py-3 text-sm outline-none focus:border-violet-400 dark:border-white/10 dark:bg-slate-900"
                                                />
                                            </label>

                                            <label className="mt-4 block text-sm font-bold text-slate-700 dark:text-slate-200">
                                                {t("editor.persona")}
                                                <textarea
                                                    data-testid="chat-ai-persona-input"
                                                    value={form.personaPrompt}
                                                    maxLength={4000}
                                                    disabled={savingMember}
                                                    onChange={(event) => updateFormField("personaPrompt", event.target.value)}
                                                    className="mt-2 min-h-36 w-full resize-y rounded-2xl border border-slate-200 bg-white px-3 py-3 text-sm outline-none focus:border-violet-400 dark:border-white/10 dark:bg-slate-900"
                                                />
                                                <span className="mt-1 block text-right text-xs text-slate-400">
                                                    {form.personaPrompt.length} / 4000
                                                </span>
                                            </label>

                                            <div className="mt-4 grid gap-3 md:grid-cols-2">
                                                <ChatAiImagePicker
                                                    label={t("editor.profileImage")}
                                                    currentUrl={profilePreview}
                                                    selectedFile={form.profileFile}
                                                    removeSelected={form.removeProfileImage}
                                                    disabled={savingMember}
                                                    inputTestId="chat-ai-profile-image-input"
                                                    onFile={(file) => changeFile("profile", file)}
                                                    onRemove={() => removeImage("profile")}
                                                    onRestore={() => restoreImage("profile")}
                                                    chooseLabel={t("editor.image.choose")}
                                                    deleteLabel={t("editor.image.delete")}
                                                    restoreLabel={t("editor.image.restore")}
                                                />
                                                <ChatAiImagePicker
                                                    label={t("editor.backgroundImage")}
                                                    currentUrl={backgroundPreview}
                                                    selectedFile={form.backgroundFile}
                                                    removeSelected={form.removeBackgroundImage}
                                                    disabled={savingMember}
                                                    inputTestId="chat-ai-background-image-input"
                                                    onFile={(file) => changeFile("background", file)}
                                                    onRemove={() => removeImage("background")}
                                                    onRestore={() => restoreImage("background")}
                                                    chooseLabel={t("editor.image.choose")}
                                                    deleteLabel={t("editor.image.delete")}
                                                    restoreLabel={t("editor.image.restore")}
                                                />
                                            </div>

                                            <div className="mt-5 flex justify-end gap-2">
                                                <button
                                                    type="button"
                                                    onClick={closeEditor}
                                                    disabled={savingMember}
                                                    className="rounded-2xl bg-white px-4 py-2.5 text-sm font-black text-slate-600 shadow-sm dark:bg-white/10 dark:text-slate-200"
                                                >
                                                    {t("editor.cancel")}
                                                </button>
                                                <button
                                                    type="button"
                                                    data-testid="chat-ai-save-member"
                                                    onClick={() => void saveMember()}
                                                    disabled={savingMember}
                                                    className="inline-flex items-center gap-2 rounded-2xl bg-violet-600 px-4 py-2.5 text-sm font-black text-white hover:bg-violet-700 disabled:opacity-60"
                                                >
                                                    {savingMember ? (
                                                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                                                    ) : (
                                                        <Save className="h-4 w-4" aria-hidden="true" />
                                                    )}
                                                    {savingMember ? t("editor.saving") : t("editor.save")}
                                                </button>
                                            </div>
                                        </div>
                                    )}

                                    {!canManage &&
                                        setting.disclosureType === "PRIVATE" &&
                                        members.length > 0 ? (
                                        <div
                                            data-testid="chat-ai-private-members-hidden"
                                            className="mt-4 rounded-3xl border border-violet-200 bg-violet-50/60 px-5 py-8 text-center dark:border-violet-400/20 dark:bg-violet-500/5"
                                        >
                                            <EyeOff className="mx-auto h-8 w-8 text-violet-400" aria-hidden="true" />
                                            <p className="mt-3 font-black text-slate-800 dark:text-slate-100">
                                                {t("members.privateHiddenTitle")}
                                            </p>
                                            <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-slate-500 dark:text-slate-300">
                                                {t("members.privateHiddenDescription")}
                                            </p>
                                        </div>
                                    ) : members.length === 0 ? (
                                        <div className="mt-4 rounded-3xl border border-dashed border-slate-300 px-5 py-10 text-center dark:border-white/15">
                                            <Bot className="mx-auto h-9 w-9 text-slate-300" aria-hidden="true" />
                                            <p className="mt-3 font-black text-slate-700 dark:text-slate-200">
                                                {t("members.empty")}
                                            </p>
                                            <p className="mt-1 text-sm text-slate-400">{t("members.emptyDescription")}</p>
                                        </div>
                                    ) : (
                                        <div className="mt-4 grid gap-3 md:grid-cols-2">
                                            {members.map((member) => (
                                                <article
                                                    key={member.aiMemberId}
                                                    data-testid={`chat-ai-member-${member.aiMemberId}`}
                                                    className="overflow-hidden rounded-3xl border border-slate-200 bg-white dark:border-white/10 dark:bg-slate-900"
                                                >
                                                    <div
                                                        className="h-20 bg-linear-to-r from-violet-100 via-sky-50 to-orange-50 bg-cover bg-center dark:from-violet-500/20 dark:via-slate-900 dark:to-orange-500/10"
                                                        style={
                                                            member.profileBackgroundImageUrl
                                                                ? { backgroundImage: `url(${member.profileBackgroundImageUrl})` }
                                                                : undefined
                                                        }
                                                    />
                                                    <div className="p-4">
                                                        <div className="flex items-start gap-3">
                                                            <ChatAiAvatar member={member} />
                                                            <div className="min-w-0 flex-1">
                                                                <div className="flex flex-wrap items-center gap-2">
                                                                    <h4 className="truncate font-black text-slate-900 dark:text-white">
                                                                        {member.nickname}
                                                                    </h4>
                                                                    <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-black text-violet-600 dark:bg-violet-500/10 dark:text-violet-200">
                                                                        AI
                                                                    </span>
                                                                </div>
                                                                <p className="mt-1 text-xs font-bold uppercase text-slate-400">
                                                                    {member.originalLanguageCode}
                                                                </p>
                                                            </div>
                                                        </div>
                                                        <p className="mt-3 line-clamp-2 min-h-10 text-sm leading-5 text-slate-500 dark:text-slate-300">
                                                            {member.bio || t("members.noBio")}
                                                        </p>
                                                        {canManage && (
                                                            <div className="mt-4 flex gap-2">
                                                                <button
                                                                    type="button"
                                                                    data-testid={`chat-ai-edit-member-${member.aiMemberId}`}
                                                                    onClick={() => openEdit(member)}
                                                                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl border border-slate-200 px-3 py-2 text-xs font-black text-slate-600 hover:border-violet-300 hover:text-violet-600 dark:border-white/10 dark:text-slate-200"
                                                                >
                                                                    <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                                                                    {t("members.edit")}
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    data-testid={`chat-ai-delete-member-${member.aiMemberId}`}
                                                                    onClick={() => openDeleteDialog(member)}
                                                                    className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-rose-200 px-3 py-2 text-xs font-black text-rose-500 hover:bg-rose-50 dark:border-rose-400/30 dark:text-rose-200 dark:hover:bg-rose-500/10"
                                                                >
                                                                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                                                    {t("members.delete")}
                                                                </button>
                                                            </div>
                                                        )}
                                                    </div>
                                                </article>
                                            ))}
                                        </div>
                                    )}
                                </section>
                            </div>
                        )}
                    </div>
                </section>
            </div>

            <ConfirmModal
                isOpen={deleteTarget !== null}
                title={t("delete.title")}
                description={
                    deleteTarget
                        ? t("delete.description", { nickname: deleteTarget.nickname })
                        : undefined
                }
                confirmLabel={t("delete.confirm")}
                variant="danger"
                layer="nested"
                onClose={closeDeleteDialog}
                onConfirm={deleteMember}
            />
        </>,
        document.body,
    );
}
