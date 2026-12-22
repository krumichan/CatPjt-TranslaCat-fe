import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { ReceiptAnalysisMode } from "@/types/accountBook";
import type { ReceiptQueueItem } from "@/types/accountBookReceiptReview";
import type { TransactionFormModalProps } from "@/types/accountBookTransactionForm";
import { useReceiptReview } from "./useReceiptReview";

export const RECEIPT_PHOTO_LIMIT = 10;

type UseReceiptWorkflowParams = Pick<TransactionFormModalProps, "onAnalyzeReceipt"
    | "onPreviewReceiptConversion"
    | "onSubmitReceiptBatch"
    | "onClose"> & {
        accountBookCurrencyCode: string;
    };
/** Owns receipt uploads, bounded parallel requests and their review results. */

export function useReceiptWorkflow({
    onAnalyzeReceipt,
    onPreviewReceiptConversion,
    onSubmitReceiptBatch,
    onClose,
    accountBookCurrencyCode,
}: UseReceiptWorkflowParams) {
    const t = useTranslations("AccountBook.detail.transactionModal");
    const [receiptQueue, setReceiptQueueState] = useState<ReceiptQueueItem[]>([]);
    const receiptQueueRef = useRef<ReceiptQueueItem[]>([]);
    const receiptAnalysisControllers = useRef(new Map<string, AbortController>());

    const replaceQueue = (next: ReceiptQueueItem[]) => {
        receiptQueueRef.current = next;
        setReceiptQueueState(next);
    };

    const updateQueue = (update: (current: ReceiptQueueItem[]) => ReceiptQueueItem[]) => replaceQueue(update(receiptQueueRef.current));
    const [receiptAnalysisMode, setReceiptAnalysisMode] = useState<ReceiptAnalysisMode>("VISION_ONLY");
    useEffect(
        () => () => {
            for (const controller of receiptAnalysisControllers.current.values()) {
                controller.abort();
            }
            receiptAnalysisControllers.current.clear();
        },
        []
    );
    const [receiptSelectionError, setReceiptSelectionError] = useState<{ selected: number; remaining: number } | null>(null);
    const analysisPending = receiptQueue.some((item) => ["queued", "analyzing"].includes(item.status));
    const isAnalyzingReceipt = receiptQueue.some((item) => item.status === "analyzing");
    const receiptReview = useReceiptReview(
        {
            onPreviewReceiptConversion,
            onSubmitReceiptBatch,
            onClose,
            accountBookCurrencyCode
        },
        analysisPending
    );

    // 完了数は現在の一覧から求める。別の写真の再試行・削除で古い件数を表示しない。
    const extracted = receiptQueue.reduce((count, item) => count + item.receiptCount, 0);
    const receiptAnalysisMessage = !analysisPending && extracted > 0
        ? t("receipt.review.analysisCompleted", { count: extracted })
        : null;

    // 一度に三枚まで分析し、同じ写真の新しいリビジョンを過去の応答で上書きしない。
    const analyzeTargets = async (targets: ReceiptQueueItem[]) => {
        if (!onAnalyzeReceipt || !targets.length || receiptReview.isBusy)
            return;
        let cursor = 0;

        const worker = async () => {
            while (cursor < targets.length) {
                const target = targets[cursor++];
                const live = receiptQueueRef.current.find((item) => item.sourceImageId === target.sourceImageId && item.revision === target.revision);
                if (!live || live.status !== "queued")
                    continue;
                updateQueue((current) => current.map((item) => item.sourceImageId === target.sourceImageId
                    && item.revision === target.revision ? {
                    ...item,
                    status: "analyzing",
                    error: null
                } : item));
                const controller = new AbortController();
                receiptAnalysisControllers.current.set(target.sourceImageId, controller);
                try {
                    const result = await onAnalyzeReceipt(target.file, receiptAnalysisMode, controller.signal);
                    const current = receiptQueueRef.current.find((item) => item.sourceImageId === target.sourceImageId && item.revision === target.revision);
                    if (!current || current.status !== "analyzing")
                        continue;
                    receiptReview.applyAnalysis(
                        result,
                        target.sourceImageId,
                        target.revision,
                        target.file.name
                    );
                    // 候補がない場合は部分成功と区別し、この写真だけ再解析できるようにする。
                    const partial = result.receipts.some((receipt) => receipt.status !== "READY");
                    updateQueue((queue) => queue.map((item) => item.sourceImageId === target.sourceImageId
                        && item.revision === target.revision ? {
                        ...item,
                        status: !result.receipts.length ? "empty" : partial ? "partial" : "success",
                        receiptCount: result.receipts.length,
                    } : item));
                } catch {
                    const current = receiptQueueRef.current.find((item) => item.sourceImageId === target.sourceImageId && item.revision === target.revision);
                    if (current?.status === "analyzing")
                        updateQueue((queue) => queue.map((item) => item.sourceImageId === target.sourceImageId && item.revision === target.revision
                            ? {
                                ...item,
                                status: "failure",
                                error: t("receipt.analysisFailed")
                            } : item));
                } finally {
                    if (receiptAnalysisControllers.current.get(target.sourceImageId) === controller) {
                        receiptAnalysisControllers.current.delete(target.sourceImageId);
                    }
                }
            }
        };

        await Promise.all(Array.from({ length: Math.min(3, targets.length) }, () => worker()));
    };

    const handleAnalyzeReceipt = async () => {
        await analyzeTargets(receiptQueueRef.current.filter((item) => item.status === "queued"));
    };

    // 選択した画像はまとめて追加し、上限を超えた場合は既存の一覧を保つ。
    const addReceiptFiles = (files: File[]) => {
        if (!files.length) return;

        const remaining = RECEIPT_PHOTO_LIMIT - receiptQueueRef.current.length;
        if (files.length > remaining) {
            setReceiptSelectionError({ selected: files.length, remaining });
            return;
        }

        const accepted = files.map((file): ReceiptQueueItem => ({
            sourceImageId: crypto.randomUUID(),
            file,
            previewUrl: typeof URL !== "undefined" && URL.createObjectURL ? URL.createObjectURL(file) : "",
            revision: 1,
            status: "queued",
            receiptCount: 0,
            error: null,
        }));
        updateQueue((current) => [...current, ...accepted]);
        setReceiptSelectionError(null);
    };

    const removeReceiptFile = (sourceImageId: string) => {
        if (receiptReview.isSubmitting || receiptReview.protectedSources?.has(sourceImageId)) return;
        receiptAnalysisControllers.current.get(sourceImageId)?.abort();
        receiptAnalysisControllers.current.delete(sourceImageId);
        const target = receiptQueueRef.current.find((item) => item.sourceImageId === sourceImageId);
        if (target?.previewUrl)
            URL.revokeObjectURL(target.previewUrl);
        updateQueue((current) => current.filter((item) => item.sourceImageId !== sourceImageId));
        receiptReview.removeSource(sourceImageId);
        setReceiptSelectionError(null);
    };

    const cancelReceiptAnalysis = (sourceImageId: string) => {
        receiptAnalysisControllers.current.get(sourceImageId)?.abort();
        receiptAnalysisControllers.current.delete(sourceImageId);
        updateQueue((current) => current.map((item) => item.sourceImageId === sourceImageId
            && item.status === "analyzing" ? { ...item, status: "canceled" } : item));
        receiptReview.removeSource(sourceImageId);
    };

    const retryReceiptAnalysis = async (sourceImageId: string) => {
        const target = receiptQueueRef.current.find((item) =>
            item.sourceImageId === sourceImageId && (item.status === "failure" || item.status === "empty")
        );
        if (receiptReview.isBusy || receiptReview.protectedSources?.has(sourceImageId)) return;
        if (!target)
            return;
        const retry = {
            ...target,
            revision: target.revision + 1,
            status: "queued" as const,
            error: null
        };
        receiptReview.removeSource(sourceImageId);
        updateQueue((current) => current.map((item) => item.sourceImageId === sourceImageId ? retry : item));
        await analyzeTargets([retry]);
    };

    return {
        receiptQueue: receiptQueue.map((item) => ({
            ...item,
            registrationPending: receiptReview.isSubmitting || receiptReview.protectedSources?.has(item.sourceImageId),
        })),
        addReceiptFiles,
        removeReceiptFile,
        cancelReceiptAnalysis,
        retryReceiptAnalysis,
        receiptReview,
        receiptAnalysisMode,
        setReceiptAnalysisMode,
        receiptAnalysisMessage,
        receiptSelectionError,
        isAnalyzingReceipt,
        handleAnalyzeReceipt,
    };
}
