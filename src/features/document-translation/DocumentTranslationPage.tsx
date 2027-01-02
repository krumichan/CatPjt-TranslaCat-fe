"use client";

import { ServiceHeading } from "@/components/service-select/ServiceHeading";
import { useSession } from "next-auth/react";
import { useLocale, useTranslations } from "next-intl";

import { isTerminalAuthError } from "@/lib/authError";
import { Link } from "@/navigation";

import { DocumentJobPanel } from "./DocumentJobPanel";
import { DocumentUploadForm } from "./DocumentUploadForm";
import { getDocumentTranslationCopy } from "./messages";
import { DOCUMENT_PANEL, DOCUMENT_PRIMARY_BUTTON } from "./styles";
import { DOCUMENT_TRANSLATION_PATH, documentJobPath } from "./model";

/** 인증된 로그인 세션 안에서만 제출 화면과 작업 상세를 표시한다. */
export function DocumentTranslationPage({ jobId }: { jobId?: string }) {
    const nav = useTranslations("Navigation.panel");
    const { data: session, status } = useSession();
    const locale = useLocale();
    const copy = getDocumentTranslationCopy(locale);
    const loginSessionId = status === "authenticated" && !isTerminalAuthError(session?.error)
        ? session?.loginSessionId : undefined;
    const returnPath = "/" + locale + (jobId ? documentJobPath(jobId) : DOCUMENT_TRANSLATION_PATH);

    // 소유 세션이 바뀌면 하위 화면의 파일, 요청 및 작업 상태도 초기화한다.
    return (
        <section className="tc-workspace grid grid-cols-1 items-start gap-4">
            <ServiceHeading art="tm-paper" title={copy.title}
                description={jobId ? undefined : nav("docsHint")} />
            {!jobId && <h2 className="b-file-heading">{copy.title}</h2>}

            {status === "loading" ? (
                <p role="status" className={DOCUMENT_PANEL}>{copy.signingIn}</p>
            ) : !loginSessionId ? (
                <div className={DOCUMENT_PANEL}>
                    <p className="font-semibold">{copy.loginRequired}</p>
                    {!jobId && <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{copy.reselect}</p>}
                    <Link
                        href={{ pathname: "/login", query: { callbackUrl: returnPath } }}
                        className={DOCUMENT_PRIMARY_BUTTON + " mt-4"}
                    >
                        {copy.login}
                    </Link>
                </div>
            ) : jobId ? (
                <DocumentJobPanel key={loginSessionId + ":" + jobId} jobId={jobId} loginSessionId={loginSessionId} copy={copy} locale={locale} />
            ) : (
                <DocumentUploadForm key={loginSessionId} loginSessionId={loginSessionId} copy={copy} />
            )}
        </section>
    );
}
