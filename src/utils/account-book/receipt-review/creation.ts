import type { AccountBookReceiptAnalysisResponse } from "@/types/accountBook";
import type { ReceiptReviewItem } from "./types";
import { recalculateAmountFacts } from "./money";
import { staleConversion } from "./conversion";

export const CONVERSION_WARNING_CODES = new Set([
    "PREVIOUS_PUBLISHED_RATE",
    "RATE_UNAVAILABLE",
    "CURRENCY_REQUIRES_REVIEW",
    "AMOUNT_REQUIRES_REVIEW",
    "DATE_REQUIRES_REVIEW",
]);

/**
 * 画像の解析結果を編集可能な領収書の配列に変換する。
 * 支払い情報から原金額を補えた場合は、算出した金額に対応する換算結果を再取得する状態で返す。
 */
export function createReceiptReview(
    response: AccountBookReceiptAnalysisResponse,
    sourceImageId = "legacy-source",
    analysisRevision = 1,
    sourceFileName = "receipt",
    reviewAssisted = false
): ReceiptReviewItem[] {
    return response.receipts.map((item, index) => {
        // 画像・解析リビジョン・領収書で編集対象を特定し、分析結果を編集項目の初期値にする。
        const review: ReceiptReviewItem = {
            clientId: `${sourceImageId}:${analysisRevision}:${item.receiptId}`,
            registrationReceiptId: `${sourceImageId}:${analysisRevision}:${index + 1}`,
            receiptId: item.receiptId,
            sourceImageId,
            analysisRevision,
            sourceFileName,
            title: item.title ?? item.storeName ?? "",
            storeName: item.storeName ?? "",
            branchName: item.branchName ?? null,
            categoryName: item.categoryName ?? "",
            categorySource: item.categorySource ?? (item.categoryName ? "EXISTING" : "FALLBACK"),
            categoryReason: item.categoryReason ?? null,
            categorySelection: item.categoryName ?? "",
            directCategoryName: "",
            purchaseTotal: item.purchaseTotal ?? item.originalAmount ?? "",
            paymentBreakdown: item.paymentBreakdown ?? [],
            cashTendered: item.cashTendered ?? null,
            change: item.change ?? null,
            originalAmount: item.bookAmount ?? item.originalAmount ?? "",
            amountPolicyVersion: item.amountPolicyVersion ?? "receipt-book-amount-v1",
            amountReason: item.amountReason ?? "PURCHASE_TOTAL_NO_PAYMENT_ALLOCATION",
            reviewStatus: item.reviewStatus ?? (item.originalAmount ? "READY" : "NEEDS_REVIEW"),
            originalCurrencyCode: item.detectedCurrencyCode ?? "",
            transactionDate: item.transactionDate ?? "",
            transactionTime: item.transactionTime ?? null,
            memo: item.memo ?? "",
            conversionQuoteId: item.conversionQuoteId,
            selected: true,
            confidence: item.confidence,
            detectedLanguage: item.detectedLanguage,
            status: item.status,
            analysisWarnings: (item.warnings ?? []).filter((warning) => !CONVERSION_WARNING_CODES.has(warning)),
            conversion: { ...item, warnings: item.warnings ?? [] },
            conversionStale: false,
            draftRevision: 0,
            reviewMode: reviewAssisted ? "ASSISTED" : "AUTOMATIC",
            reviewedRevision: reviewAssisted ? null : 0,
            sourceRegion: item.boundingBox ?? item.identitySourceBox ?? null,
            branchOmittedByUser: false,
            manuallyAdded: false,
            amountCorrection: null,
            analysisTraceId: response.analysisTraceId ?? null,
        };
        // 原金額が未入力の場合に限り、支払い情報と合計から金額の補完を試みる。
        const hasPaymentFacts = review.paymentBreakdown.length > 0
            || (review.cashTendered?.trim() && review.change?.trim());
        if (review.originalAmount.trim()
            || !hasPaymentFacts
            || review.reviewStatus === "EXCLUDED"
            || review.amountPolicyVersion !== "receipt-book-amount-v1") {
            return review;
        }

        const reconciled = recalculateAmountFacts(review);
        if (reconciled.reviewStatus !== "READY") {
            return review;
        }

        // 補完後の金額で取り直すため、解析時に付いた換算結果を無効にする。
        return { ...reconciled, conversionStale: true, conversion: staleConversion(reconciled) };
    });
}

/**
 * 画像内でユーザーが選んだ領域から空の編集項目を作成する。
 * 必須項目の入力、確認リビジョンの確定、帳簿通貨の換算を経るまでは登録待ちの状態で返す。
 */
export function createManualReceiptReview(
    sourceImageId: string,
    analysisRevision: number,
    sourceFileName: string,
    sourceRegion: number[],
    accountBookCurrencyCode: string,
    receiptId = `manual-${crypto.randomUUID()}`
): ReceiptReviewItem {
    return {
        clientId: `${sourceImageId}:${analysisRevision}:${receiptId}`,
        registrationReceiptId: receiptId,
        receiptId,
        sourceImageId,
        analysisRevision,
        sourceFileName,
        title: "",
        storeName: "",
        branchName: null,
        categoryName: "",
        categorySource: "USER",
        categoryReason: "USER_ADDED_FROM_SOURCE_REGION",
        categorySelection: "",
        directCategoryName: "",
        purchaseTotal: "",
        paymentBreakdown: [],
        cashTendered: null,
        change: null,
        originalAmount: "",
        amountPolicyVersion: "receipt-book-amount-v1",
        amountReason: "MISSING_OR_INVALID_PURCHASE_TOTAL",
        reviewStatus: "NEEDS_REVIEW",
        originalCurrencyCode: "",
        transactionDate: "",
        transactionTime: null,
        memo: null,
        conversionQuoteId: null,
        selected: true,
        confidence: null,
        detectedLanguage: null,
        status: "NEEDS_REVIEW",
        analysisWarnings: ["USER_ADDED_RECEIPT_REGION"],
        // 初回の換算に必要な帳簿通貨だけ引き継ぎ、金額とレートは空欄にする。
        conversion: {
            accountBookCurrencyCode,
            convertedAmount: null,
            exchangeRate: null,
            requestedRateDate: null,
            effectiveRateDate: null,
            exchangeRateProvider: null,
            rateFetchedAt: null,
            convertedAt: null,
            roundingPrecision: 0,
            roundingMode: "HALF_UP",
            conversionPolicyVersion: "receipt-fx-v1",
            conversionQuoteId: null,
            conversionStatus: "NEEDS_REVIEW",
            rateDateFallback: false,
            warnings: [],
        },
        conversionStale: true,
        draftRevision: 0,
        reviewMode: "ASSISTED",
        reviewedRevision: null,
        sourceRegion,
        branchOmittedByUser: false,
        manuallyAdded: true,
        amountCorrection: null,
        analysisTraceId: null,
    };
}
