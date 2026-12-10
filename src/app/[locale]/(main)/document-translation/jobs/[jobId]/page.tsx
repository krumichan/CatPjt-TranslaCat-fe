import { notFound } from "next/navigation";

import { DocumentTranslationPage } from "@/features/document-translation/DocumentTranslationPage";
import { isDocumentJobId } from "@/features/document-translation/model";

/** 새로고침과 직접 링크에서 같은 작업을 열고 잘못된 식별자는 404로 처리한다. */
export default async function DocumentTranslationJobRoute({
    params,
}: {
    params: Promise<{ jobId: string }>;
}) {
    const { jobId } = await params;

    // 상세 화면을 마운트하기 전에 지원하는 작업 식별자 형식을 확인한다.
    if (!isDocumentJobId(jobId)) {
        notFound();
    }

    return <DocumentTranslationPage jobId={jobId} />;
}
