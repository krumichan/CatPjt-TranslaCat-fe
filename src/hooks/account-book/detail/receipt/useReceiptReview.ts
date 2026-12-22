import { useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type {
    AccountBookReceiptAnalysisResponse,
    ReceiptCategoryOption,
    ReceiptCategorySource
} from "@/types/accountBook";
import {
    applyReceiptConversion,
    applyReceiptInlineAmountCorrection,
    completeReceiptReview,
    createManualReceiptReview,
    createReceiptReview,
    editReceiptCategorySelection,
    editReceiptReview,
    editReceiptPayment,
    hasValidReceiptSource,
    receiptSourceKey,
    selectReceiptReview,
    selectRegisterableReceiptReviews,
    summarizeReceiptSelection,
    validateReceiptForRegistration,
    toReceiptCandidate,
    type ReceiptEditableField,
    type ReceiptReviewItem,
} from "@/utils/account-book/receiptReview";
import type { TransactionFormModalProps } from "@/types/accountBookTransactionForm";
import { RECEIPT_BATCH_LIMIT } from "@/utils/account-book/receipt-review/batch";
import {
    prepareReceiptSubmission,
    ReceiptRegistrationRejected,
} from "@/utils/account-book/receipt-review/submission";

type Props = Pick<TransactionFormModalProps, "onPreviewReceiptConversion" | "onSubmitReceiptBatch" | "onClose"> & {
    accountBookCurrencyCode: string;
};

/** 후보를 편집하고 저장한다. 응답을 잃은 등록은 목록 변화와 무관하게 원본 키와 본문을 보존한다. */
export function useReceiptReview(
    {
        onPreviewReceiptConversion,
        onSubmitReceiptBatch,
        onClose,
        accountBookCurrencyCode
    }: Props,
    analysisPending = false
) {
    const t = useTranslations("AccountBook.detail.transactionModal.receipt.review");
    const [items, setItems] = useState<ReceiptReviewItem[]>([]);
    const itemsRef = useRef<ReceiptReviewItem[]>([]);
    const commitItems = (update: (current: ReceiptReviewItem[]) => ReceiptReviewItem[]) => setItems((current) => {
        const next = update(current);
        itemsRef.current = next;
        return next;
    });
    const [categoryOptions, setCategoryOptions] = useState<ReceiptCategoryOption[]>([]);
    const [warnings, setWarnings] = useState<string[]>([]);
    const [previewingId, setPreviewingId] = useState<string | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const batchAttempt = useRef<ReturnType<typeof prepareReceiptSubmission> | null>(null);
    const submitting = useRef(false);
    const [protectedSources, setProtectedSources] = useState<ReadonlySet<string> | null>(null);
    const unconfirmed = protectedSources !== null;
    const amountRequestVersions = useRef(new Map<string, number>());
    const reviewAssisted = process.env.NEXT_PUBLIC_RECEIPT_REVIEW_ASSISTED === "true";
    const selectionSummary = useMemo(() => summarizeReceiptSelection(items), [items]);
    const exceedsLimit = selectionSummary.selectedCount > RECEIPT_BATCH_LIMIT;
    const canSubmit = !analysisPending && !!onSubmitReceiptBatch && (
        unconfirmed || (!exceedsLimit && selectionSummary.selectedCount > 0 && selectionSummary.blockedCount === 0)
    );
    const isBusy = isSubmitting || previewingId !== null;

    function applyAnalysis(
        response: AccountBookReceiptAnalysisResponse,
        sourceImageId = "legacy-source",
        analysisRevision = 1,
        sourceFileName = "receipt"
    ) {
        const analyzedItems = createReceiptReview(
            response,
            sourceImageId,
            analysisRevision,
            sourceFileName,
            reviewAssisted
        );
        commitItems((current) => [
            ...current.filter((item) => item.sourceImageId !== sourceImageId),
            ...analyzedItems,
        ]);
        setWarnings((current) => [...new Set([...current, ...(response.warnings ?? [])])]);
        setCategoryOptions((current) => {
            const options = new Map(current.map((option) => [option.name.toLocaleLowerCase(), option]));
            for (const option of response.categoryOptions ?? [])
                options.set(option.name.toLocaleLowerCase(), option);
            for (const item of analyzedItems) {
                const name = item.categoryName.trim();
                const key = name.toLocaleLowerCase();
                if (name && !options.has(key))
                    options.set(key, { name, source: item.categorySource });
            }
            return [...options.values()];
        });
        setError(null);
    }

    function addManualCandidate(
        sourceImageId: string,
        analysisRevision: number,
        sourceFileName: string,
        sourceRegion: number[]
    ) {
        if (!reviewAssisted || isBusy)
            return;
        const item = createManualReceiptReview(
            sourceImageId,
            analysisRevision,
            sourceFileName,
            sourceRegion,
            accountBookCurrencyCode
        );
        commitItems((current) => [...current, item]);
    }

    function completeReview(clientId: string) {
        if (!reviewAssisted || isBusy)
            return;
        commitItems((current) => current.map((item) => item.clientId === clientId
            ? completeReceiptReview(item) : item));
    }

    // 미확정 거래의 원본은 고정하지만 관련 없는 분석 실패 사진은 정리할 수 있다.
    function removeSource(sourceImageId: string) {
        if (batchAttempt.current?.sourceIds.has(sourceImageId)) return;
        commitItems((current) => current.filter((item) => item.sourceImageId !== sourceImageId));
    }

    function reset() {
        if (submitting.current || batchAttempt.current) return;
        commitItems(() => []);
        setCategoryOptions([]);
        setWarnings([]);
        setError(null);
    }

    function edit(clientId: string, field: ReceiptEditableField, value: string) {
        if (isSubmitting)
            return;
        commitItems((current) => current.map((item) => item.clientId === clientId
            ? {
                ...editReceiptReview(item, field, value),
                draftRevision: item.draftRevision + 1
            } : item));
        setError(null);
    }

    function select(clientId: string, selected: boolean) {
        if (isBusy)
            return;
        commitItems((current) => selectReceiptReview(current, clientId, selected));
    }

    function editPayment(clientId: string, index: number, amount: string) {
        if (isSubmitting)
            return;
        commitItems((current) => current.map((item) => item.clientId === clientId
            ? {
                ...editReceiptPayment(item, index, amount),
                draftRevision: item.draftRevision + 1
            } : item));
        setError(null);
    }

    function applyDraft(clientId: string, draft: ReceiptReviewItem, baseRevision = draft.draftRevision): boolean {
        // 화면의 비활성화와 별개로 적용 경계에서도 재계산되지 않은 draft를 차단한다.
        if (isBusy || draft.clientId !== clientId
            || validateReceiptForRegistration(draft).blockingIssues.some((issue) => issue.field === "conversion"))
            return false;
        const currentItem = itemsRef.current.find((item) => item.clientId === clientId);
        if (!currentItem || currentItem.draftRevision !== baseRevision
            || currentItem.analysisRevision !== draft.analysisRevision)
            return false;
        const nextRevision = currentItem.draftRevision + 1;
        commitItems((current) => current.map((item) => item.clientId === clientId
            ? {
                ...draft,
                selected: item.selected,
                draftRevision: nextRevision,
                reviewedRevision: draft.reviewedRevision === baseRevision ? nextRevision : null,
            } : item));
        setError(null);
        return true;
    }

    function updateCategory(clientId: string, value: string, source: ReceiptCategorySource) {
        if (isSubmitting)
            return;
        commitItems((current) => current.map((item) => item.clientId === clientId
            ? {
                ...editReceiptCategorySelection(item, value, source),
                draftRevision: item.draftRevision + 1
            }
            : item));
        setError(null);
    }

    function selectRegisterable() {
        if (isBusy)
            return;
        commitItems((current) => selectRegisterableReceiptReviews(current));
    }

    async function preview(clientId: string) {
        const item = items.find((candidate) => candidate.clientId === clientId);
        if (!item || !hasValidReceiptSource(item) || !onPreviewReceiptConversion || isBusy)
            return;
        const sourceKey = receiptSourceKey(item);
        setPreviewingId(clientId);
        setError(null);
        try {
            const conversion = await onPreviewReceiptConversion(toReceiptCandidate(item));
            commitItems((current) => current.map((candidate) => candidate.clientId === clientId
                ? applyReceiptConversion(candidate, sourceKey, conversion) : candidate));
            return true;
        } catch {
            setError(t("previewFailed"));
            return false;
        } finally {
            setPreviewingId(null);
        }
    }

    function cancelAmountRecalculation(clientId: string) {
        amountRequestVersions.current.set(clientId, (amountRequestVersions.current.get(clientId) ?? 0) + 1);
        setPreviewingId((current) => current === clientId ? null : current);
    }

    async function recalculateAmount(clientId: string, value: string): Promise<"APPLIED" | "INVALID" | "FAILED" | "CANCELLED" | "DETAILS_REQUIRED"> {
        const item = itemsRef.current.find((candidate) => candidate.clientId === clientId);
        if (!item || isBusy || !onPreviewReceiptConversion)
            return "FAILED";
        const corrected = applyReceiptInlineAmountCorrection(item, value);
        if (!corrected)
            return "DETAILS_REQUIRED";
        const changed = { ...corrected, draftRevision: item.draftRevision + 1 };
        if (!hasValidReceiptSource(changed))
            return "INVALID";
        const previousSourceKey = receiptSourceKey(item);
        const sourceKey = receiptSourceKey(changed);
        const requestVersion = (amountRequestVersions.current.get(clientId) ?? 0) + 1;
        amountRequestVersions.current.set(clientId, requestVersion);
        setPreviewingId(clientId);
        setError(null);
        try {
            const conversion = await onPreviewReceiptConversion(toReceiptCandidate(changed));
            if (amountRequestVersions.current.get(clientId) !== requestVersion)
                return "CANCELLED";
            const currentItem = itemsRef.current.find((candidate) => candidate.clientId === clientId);
            if (!currentItem || currentItem.draftRevision !== item.draftRevision
                || receiptSourceKey(currentItem) !== previousSourceKey)
                return "FAILED";
            const converted = applyReceiptConversion({ ...changed, selected: currentItem.selected }, sourceKey, conversion);
            if (validateReceiptForRegistration(converted).blockingIssues.some((issue) => issue.field === "conversion")) {
                setError(t("previewFailed"));
                return "FAILED";
            }
            commitItems((current) => current.map((candidate) => {
                if (candidate.clientId !== clientId
                    || candidate.draftRevision !== item.draftRevision
                    || receiptSourceKey(candidate) !== previousSourceKey)
                    return candidate;

                return { ...converted, selected: candidate.selected };
            }));
            return "APPLIED";
        } catch {
            if (amountRequestVersions.current.get(clientId) !== requestVersion)
                return "CANCELLED";
            setError(t("previewFailed"));
            return "FAILED";
        } finally {
            if (amountRequestVersions.current.get(clientId) === requestVersion)
                setPreviewingId((current) => current === clientId ? null : current);
        }
    }

    async function previewDraft(item: ReceiptReviewItem, isCurrent = () => true): Promise<ReceiptReviewItem> {
        if (!hasValidReceiptSource(item) || !onPreviewReceiptConversion || isBusy)
            return item;
        const sourceKey = receiptSourceKey(item);
        setPreviewingId(item.clientId);
        setError(null);
        try {
            const conversion = await onPreviewReceiptConversion(toReceiptCandidate(item));
            // 닫힌 모달의 늦은 응답/오류는 현재 화면에 게시하지 않는다.
            if (!isCurrent())
                return item;
            const converted = applyReceiptConversion(item, sourceKey, conversion);
            if (validateReceiptForRegistration(converted).blockingIssues.some((issue) => issue.field === "conversion"))
                setError(t("previewFailed"));
            return converted;
        } catch {
            if (isCurrent())
                setError(t("previewFailed"));
            return item;
        } finally {
            setPreviewingId(null);
        }
    }

    // 저장 응답을 잃었으면 서버가 기존 등록을 돌려주도록 최초 요청을 그대로 보낸다.
    async function submit() {
        if (!canSubmit || !onSubmitReceiptBatch || isBusy || analysisPending || submitting.current)
            return;

        // 렌더 전에 연달아 눌러도 동시에 두 번 호출되지 않게 동기적으로 잠근다.
        submitting.current = true;
        setIsSubmitting(true);
        setError(null);
        try {
            const attempt = batchAttempt.current ?? prepareReceiptSubmission(items);
            batchAttempt.current = attempt;
            await onSubmitReceiptBatch(attempt.request, attempt.idempotencyKey);

            // 상한 때문에 나누어 등록하거나 확인 중 새 후보가 추가되면 남은 후보를 계속 검토한다.
            batchAttempt.current = null;
            setProtectedSources(null);
            if (items.length > RECEIPT_BATCH_LIMIT || items.some((item) => item.selected && !attempt.clientIds.has(item.clientId))) {
                commitItems((current) => current.filter((item) => !attempt.clientIds.has(item.clientId)));
            } else {
                onClose();
            }
        } catch (failure) {
            if (failure instanceof ReceiptRegistrationRejected) batchAttempt.current = null;
            setProtectedSources(batchAttempt.current?.sourceIds ?? null);
            if (!batchAttempt.current) setError(t("registrationFailed"));
        } finally {
            submitting.current = false;
            setIsSubmitting(false);
        }
    }

    return {
        items,
        warnings,
        categoryOptions,
        error: unconfirmed ? t("registrationUnconfirmed") : error,
        unconfirmed,
        exceedsLimit,
        protectedSources,
        previewingId,
        isSubmitting,
        isBusy,
        selectedCount: selectionSummary.selectedCount,
        selectionSummary,
        canSubmit,
        reviewAssisted,
        clearError: () => setError(null),
        applyAnalysis,
        addManualCandidate,
        completeReview,
        removeSource,
        reset,
        edit,
        editPayment,
        applyDraft,
        updateCategory,
        recalculateAmount,
        cancelAmountRecalculation,
        select,
        selectRegisterable,
        preview,
        previewDraft,
        submit,
        validate: validateReceiptForRegistration
    };
}

export type ReceiptReviewController = ReturnType<typeof useReceiptReview>;
