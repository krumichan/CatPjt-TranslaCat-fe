import type { ReceiptRegistrationCandidate } from "@/types/accountBook";
import { isPositiveDecimal } from "../decimalInput";
import type {
    ReceiptReviewItem,
    ReceiptRegistrationValidation,
    ReceiptBlockingIssue,
    ReceiptBlockingField
} from "./types";
import { isValidPositiveMoney } from "./money";
import { conversionMatchesReceiptSource } from "./conversion";

/**
 * 画像に対して正規化した4座標が、0〜1の範囲で面積を持つ矩形を表しているかを確認する。
 */
export function isValidSourceRegion(value: number[] | null): value is [
    number,
    number,
    number,
    number
] {
    return Boolean(value
        && value.length === 4
        && value.every((part) => Number.isFinite(part) && part >= 0 && part <= 1)
        && value[0] < value[2]
        && value[1] < value[3]);
}

/**
 * 登録候補が現在の金額計算方針、原画像と解析リビジョン、および取引日時の形式を満たすかを判定する。
 */
export function hasValidReceiptSource(item: ReceiptRegistrationCandidate): boolean {
    const date = item.transactionDate;
    const [integerPart, fractionPart = ""] = item.originalAmount.trim().split(".");
    // 日付は形式を確認してから同じ日付へ戻るかを検査し、存在しない日が繰り上がるケースを除外する。
    return isPositiveDecimal(item.originalAmount)
        && isPositiveDecimal(item.purchaseTotal)
        && item.paymentBreakdown.every((payment) => isPositiveDecimal(payment.amount))
        && item.reviewStatus === "READY"
        && item.amountPolicyVersion === "receipt-book-amount-v1"
        && item.sourceImageId.trim().length > 0
        && item.analysisRevision > 0
        && integerPart.replace(/^0+/, "").length <= 20
        && fractionPart.length <= 8
        && /^[A-Z]{3}$/.test(item.originalCurrencyCode)
        && /^\d{4}-\d{2}-\d{2}$/.test(date)
        && (!item.transactionTime || /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(item.transactionTime))
        && Number.isFinite(Date.parse(`${date}T00:00:00Z`))
        && new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) === date;
}

/**
 * 登録候補の原資料に加え、必須のタイトルとカテゴリ、および任意の表示欄が長さの制約を満たすかを返す。
 */
export function hasValidReceiptFields(item: ReceiptRegistrationCandidate): boolean {
    return hasValidReceiptSource(item)
        && item.title.trim().length > 0
        && item.title.trim().length <= 100
        && item.categoryName.trim().length > 0
        && item.categoryName.trim().length <= 50
        && (item.storeName?.trim().length ?? 0) <= 100
        && (item.branchName?.trim().length ?? 0) <= 100
        && (item.memo?.trim().length ?? 0) <= 500;
}

/**
 * 換算とユーザー確認を含む登録検証から、登録可否だけを取り出して返す。
 */
export function canRegisterReceipt(item: ReceiptReviewItem): boolean {
    return validateReceiptForRegistration(item).registrable;
}

/**
 * 現在の編集項目から登録を妨げる問題を集め、該当する入力欄へ案内できる形で返す。
 * 分析と換算の警告は別にまとめ、表示するだけの警告で登録を妨げない。
 */
export function validateReceiptForRegistration(item: ReceiptReviewItem): ReceiptRegistrationValidation {
    const blockingIssues: ReceiptBlockingIssue[] = [];
    const add = (code: ReceiptBlockingIssue["code"], field: ReceiptBlockingField) => blockingIssues.push({ code, field });
    // 画面の入力欄は空欄か長さ超過かを区別し、修正箇所を特定できるようにする。
    const title = item.title.trim();
    const category = item.categoryName.trim();
    if (!title)
        add("TITLE_REQUIRED", "title");
    else if (title.length > 100)
        add("TITLE_TOO_LONG", "title");
    if (!category)
        add("CATEGORY_REQUIRED", "categoryName");
    else if (category.length > 50)
        add("CATEGORY_TOO_LONG", "categoryName");
    if ((item.storeName?.trim().length ?? 0) > 100)
        add("STORE_TOO_LONG", "storeName");
    if ((item.branchName?.trim().length ?? 0) > 100)
        add("BRANCH_TOO_LONG", "branchName");
    if ((item.memo?.trim().length ?? 0) > 500)
        add("MEMO_TOO_LONG", "memo");

    // 合計と支払明細の問題を先に付ける。精算の不一致理由がある場合は、修正すべき根拠の欄を指す。
    if (!isValidPositiveMoney(item.purchaseTotal))
        add("PURCHASE_TOTAL_INVALID", "purchaseTotal");
    if (item.paymentBreakdown.some((payment) => !isValidPositiveMoney(payment.amount)))
        add("PAYMENT_INVALID", "paymentBreakdown");
    if (item.reviewStatus !== "READY" && item.amountReason === "PAYMENT_TOTAL_MISMATCH")
        add("PAYMENT_TOTAL_MISMATCH", "paymentBreakdown");
    else if (item.reviewStatus !== "READY" && item.amountReason === "INVALID_CASH_FACTS")
        add("INVALID_CASH_FACTS", "cashTendered");
    else if (!isValidPositiveMoney(item.originalAmount) || item.reviewStatus !== "READY")
        add("BOOK_AMOUNT_INVALID", "originalAmount");
    if (item.amountPolicyVersion !== "receipt-book-amount-v1")
        add("AMOUNT_POLICY_INVALID", "originalAmount");

    // 取引日時と原資料の場所を検証してから、同じ内容に対する換算とユーザー確認が残っているかを見る。
    if (!/^[A-Z]{3}$/.test(item.originalCurrencyCode))
        add("CURRENCY_INVALID", "originalCurrencyCode");
    const date = item.transactionDate;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)
        || !Number.isFinite(Date.parse(`${date}T00:00:00Z`))
        || new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date)
        add("DATE_INVALID", "transactionDate");
    if (item.transactionTime && !/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(item.transactionTime))
        add("TIME_INVALID", "transactionTime");
    if (!item.sourceImageId.trim() || item.analysisRevision <= 0)
        add("SOURCE_INVALID", "source");
    else if (item.reviewMode === "ASSISTED" && !isValidSourceRegion(item.sourceRegion))
        add("SOURCE_INVALID", "source");
    // 同じ原資料に紐づく換算かを先に確認し、有効な場合に限って金額と見積もりIDを検証する。
    const conversionStale = item.conversionStale || !conversionMatchesReceiptSource(item);
    if (conversionStale)
        add("QUOTE_STALE", "conversion");
    else if (!["CONVERTED", "NOT_REQUIRED"].includes(item.conversion.conversionStatus)
        || typeof item.conversion.convertedAmount !== "string"
        || !isValidPositiveMoney(item.conversion.convertedAmount))
        add("CONVERSION_UNAVAILABLE", "conversion");
    if (!conversionStale && !/^[a-f0-9]{64}$/.test(item.conversion.conversionQuoteId ?? ""))
        add("QUOTE_MISSING", "conversion");
    if (item.reviewMode === "ASSISTED" && item.reviewedRevision !== item.draftRevision)
        add("REVIEW_CONFIRMATION_REQUIRED", "review");

    return {
        registrable: blockingIssues.length === 0,
        blockingIssues,
        advisoryWarnings: [...new Set([...item.analysisWarnings, ...(item.conversion.warnings ?? [])])],
    };
}

/**
 * 選択済み項目を対象に登録可能な件数と修正が必要な件数を返す。元の選択値を更新しない。
 */
export function summarizeReceiptSelection(items: ReceiptReviewItem[]) {
    const selected = items.filter((item) => item.selected);
    const registrableCount = selected.filter((item) => validateReceiptForRegistration(item).registrable).length;

    return {
        selectedCount: selected.length,
        registrableCount,
        blockedCount: selected.length - registrableCount
    };
}

/**
 * 検証を通過した領収書だけを選択済みにした新しい配列を返す。
 */
export function selectRegisterableReceiptReviews(items: ReceiptReviewItem[]): ReceiptReviewItem[] {
    return items.map((item) => ({ ...item, selected: validateReceiptForRegistration(item).registrable }));
}

/**
 * 対象の編集用IDに一致する項目だけの選択を切り替え、元の並び順を保った配列を返す。
 */
export function selectReceiptReview(items: ReceiptReviewItem[], clientId: string, selected: boolean): ReceiptReviewItem[] {
    return items.map((item) => item.clientId === clientId ? { ...item, selected } : item);
}
