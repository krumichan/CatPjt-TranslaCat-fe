"use client";

import { Surface } from "@/components/common/Surface";
import { ArrowLeft, LoaderCircle, RefreshCw } from "lucide-react";
import { useTranslations } from "next-intl";

import ConfirmModal from "@/components/common/ConfirmModal";
import { GuideHelpLink } from "@/components/common/GuideHelpLink";
import { ServiceHeading } from "@/components/service-select/ServiceHeading";
import { SupportComposerSmart } from "@/components/support/SupportComposerSmart";
import { SupportContentDetail } from "@/components/support/SupportContentDetail";
import { SupportInquiryDetail } from "@/components/support/SupportInquiryDetail";
import { SupportList } from "@/components/support/SupportList";
import { SupportNavigation } from "@/components/support/SupportNavigation";
import { supportSecondaryButton } from "@/components/support/supportStyles";
import type { SupportController } from "@/hooks/support/useSupportController";

/** 고객지원에서 현재 탭의 목록, 상세, 작성 화면을 표시한다. 로그인과 조회 상태를 먼저 안내하고 변경·삭제·이동은 컨트롤러에 위임한다. */
export function SupportView({ controller }: { controller: SupportController }) {
    const t = useTranslations("Support");
    const { detail, isComposing, isLoading, error, actionError, tab, id } = controller;

    // 조회 상태와 개별 작업 오류를 나누고, 인증과 조회가 준비된 경우에만 현재 화면을 연다.
    return (
        <div className="tc-workspace space-y-4">
            <ServiceHeading art={controller.isAdmin ? "tm-admin" : "tm-help"}
                title={t(controller.isAdmin ? "adminTitle" : "title")}>
                <GuideHelpLink topic="support" variant="text" />
            </ServiceHeading>

            <div className="b-support flex min-h-[min(60dvh,620px)] flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm md:flex-row dark:border-white/10 dark:bg-slate-900">
                <SupportNavigation controller={controller} />

                <section
                    aria-label={t("contentRegion")}
                    aria-busy={isLoading || controller.isBusy}
                    className="min-w-0 flex-1 p-4 sm:p-6"
                >
                    {!isComposing && controller.authStatus === "authenticated" && (
                        <button
                            type="button"
                            disabled={isLoading || controller.isBusy}
                            onClick={controller.reload}
                            aria-label={t("refresh")}
                            className="float-right ml-3 rounded-lg p-2 text-slate-400 hover:bg-slate-50 hover:text-[var(--tc-service-support)] disabled:opacity-50 dark:hover:bg-white/5"
                        >
                            <RefreshCw className="h-4 w-4" aria-hidden="true" />
                        </button>
                    )}
                    {(id || isComposing) && (
                        <button
                            type="button"
                            disabled={controller.isBusy}
                            onClick={() => controller.navigate(tab)}
                            className="mb-7 inline-flex min-h-9 items-center gap-2 text-sm text-slate-500 hover:text-[var(--tc-service-support)] disabled:opacity-50 dark:text-slate-400"
                        >
                            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                            {t("backToList")}
                        </button>
                    )}

                    {actionError && (
                        <p role="alert" className="mb-5 rounded-xl bg-red-50 p-4 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">
                            {t(`error.${actionError}`)}
                        </p>
                    )}

                    {controller.authStatus === "unauthenticated" ? (
                        <p className="py-16 text-center text-sm text-slate-500">{t("loginRequired")}</p>
                    ) : isLoading ? (
                        <div role="status" className="flex items-center justify-center gap-3 py-24 text-sm text-slate-500">
                            <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden="true" />
                            {t("loading")}
                        </div>
                    ) : error ? (
                        <div className="space-y-4 py-16 text-center">
                            <p role="alert" className="text-sm text-slate-500">{t(`error.${error}`)}</p>
                            <button type="button" onClick={controller.reload} className={supportSecondaryButton}>
                                {t("retry")}
                            </button>
                        </div>
                    ) : isComposing ? (
                        <Surface title={t(controller.isEditing ? "notices.editTitle" : `${tab}.composeTitle`)}
                            className="b-support-editor" busy={controller.isBusy}
                            help={<GuideHelpLink topic={`support/${tab}`} />}
                            onDismiss={() => { if (!controller.isBusy) controller.navigate(tab); }}>
                            <SupportComposerSmart key={controller.scope} controller={controller} />
                        </Surface>
                    ) : detail && id ? (
                        "status" in detail ? (
                            <SupportInquiryDetail key={detail.id} inquiry={detail} controller={controller} />
                        ) : (
                            <SupportContentDetail item={detail} controller={controller} />
                        )
                    ) : (
                        <SupportList key={tab} controller={controller} />
                    )}
                </section>
            </div>

            <ConfirmModal
                isOpen={controller.deleteOpen}
                title={t("notices.deleteTitle")}
                description={t("notices.deleteDescription")}
                confirmLabel={t("delete")}
                variant="danger"
                isLoading={controller.isBusy}
                onClose={() => controller.setDeleteOpen(false)}
                onConfirm={async () => {
                    await controller.deleteNotice();
                }}
            />
        </div>
    );
}
