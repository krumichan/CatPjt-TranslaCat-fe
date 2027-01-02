import { Choice } from "@/components/common/Choice";
import { useReceiptAnalysisPanel } from "@/hooks/account-book/detail/receipt/useReceiptAnalysisPanel";
import { RECEIPT_PHOTO_LIMIT } from "@/hooks/account-book/detail/receipt/useReceiptWorkflow";
import type { ReceiptQueueItem } from "@/types/accountBookReceiptReview";
import { ChevronDown, ChevronUp, ImagePlus, Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import ReceiptFileQueueItem from "./ReceiptFileQueueItem";
import type { ReceiptAnalysisMode } from "@/types/accountBook";
import { selectClassName } from "./constants";
import ReceiptSourceRegionPicker from "./ReceiptSourceRegionPicker";

type Props = {
    receiptQueue: ReceiptQueueItem[];
    receiptAnalysisMode: ReceiptAnalysisMode;
    receiptAnalysisMessage: string | null;
    receiptSelectionError: { selected: number; remaining: number } | null;
    isAnalyzingReceipt: boolean;
    disabled: boolean;
    canAnalyzeReceipt: boolean;
    onAnalysisModeChange: (mode: ReceiptAnalysisMode) => void;
    onFilesChange: (files: File[]) => void;
    onAnalyzeReceipt: () => void;
    onRemove: (sourceImageId: string) => void;
    onCancel: (sourceImageId: string) => void;
    onRetry: (sourceImageId: string) => void;
    reviewAssisted: boolean;
    onAddMissingReceipt: (
        sourceImageId: string,
        revision: number,
        fileName: string,
        region: number[]
    ) => void;
};

/** 写真の選択数と分析進捗を表示し、追加・取消・再試行を呼び出し元に委ねる。
 * 手動補完の確定では、選択中の元画像 ID とリビジョンを領域と一緒に渡す。
 */
export default function ReceiptAnalysisPanel({
    receiptQueue,
    receiptAnalysisMode,
    receiptAnalysisMessage,
    receiptSelectionError,
    isAnalyzingReceipt,
    disabled,
    canAnalyzeReceipt,
    onAnalysisModeChange,
    onFilesChange,
    onAnalyzeReceipt,
    onRemove,
    onCancel,
    onRetry,
    reviewAssisted,
    onAddMissingReceipt,
}: Props) {
    const t = useTranslations("AccountBook.detail.transactionModal");
    const {
        expanded,
        receiptCount,
        progressCount,
        failureCount,
        toggle,
        regionSource,
        setRegionSourceId,
        closeRegionPicker,
    } = useReceiptAnalysisPanel(receiptQueue);

    // 分析結果の有無を先に判定し、結果があれば確認一覧の表示領域を空ける。
    const hasResults = receiptCount > 0;
    const remaining = RECEIPT_PHOTO_LIMIT - receiptQueue.length;
    return (
        // 결과 전에는 업로드가 남은 높이를 사용하고, 결과 후에는 검토 목록에 공간을 돌려준다.
        <div className={`mb-2 min-w-0 rounded-2xl border border-slate-200 bg-slate-50/90 p-2 sm:mb-3 sm:p-4 dark:border-white/10 dark:bg-black/25 ${hasResults ? "shrink-0" : "flex min-h-0 flex-1 flex-col"}`}>
            <button
                type="button"
                onClick={toggle}
                aria-expanded={expanded}
                aria-controls="receipt-analysis-content"
                className="flex w-full shrink-0 items-center justify-between gap-3 rounded-lg text-left focus:outline-none focus:ring-2 focus:ring-orange-500/30"
            >
                <span className="flex min-w-0 items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
                    <ImagePlus
                        size={18}
                        className="shrink-0"
                    />
                    <span className="truncate">
                        {t("receipt.title")}
                    </span>
                </span>
                <span className="flex shrink-0 items-center gap-2 text-[11px] text-slate-500 dark:text-slate-300">
                    {t(
                        "receipt.summary",
                        {
                            photos: receiptQueue.length,
                            receipts: receiptCount,
                            progress: progressCount,
                            failures: failureCount
                        }
                    )}
                    {expanded ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
                </span>
            </button>
            {receiptSelectionError && (
                <p
                    className="mt-2 shrink-0 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-500/10 dark:text-red-300"
                    role="alert"
                    data-testid="receipt-selection-error"
                >
                    {t("receipt.selectionOverflow", receiptSelectionError)}
                </p>
            )}
            <div
                id="receipt-analysis-content"
                hidden={!expanded}
                className={`overflow-y-auto overscroll-contain pr-1 ${hasResults ? "max-h-[min(24dvh,10rem)] sm:max-h-[min(48dvh,32rem)]" : "min-h-0 flex-1"}`}
            >
                <p className="rounded-xl bg-orange-50 px-3 py-2 text-xs text-orange-700 dark:bg-orange-500/10 dark:text-orange-300">
                    {t("receipt.description")}
                </p>
                <label className="mt-4 block">
                    <span className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                        {t("receipt.analysisMode")}
                    </span>
                    <Choice
                        value={receiptAnalysisMode}
                        disabled={disabled || isAnalyzingReceipt}
                        onChange={(event) => onAnalysisModeChange(event.target.value as ReceiptAnalysisMode)}
                        className={selectClassName}
                    >
                        <option value="VISION_ONLY">
                            {t("receipt.analysisModes.visionOnly")}
                        </option>
                        <option value="OCR_WITH_AI">
                            {t("receipt.analysisModes.ocrWithAi")}
                        </option>
                        <option value="VISION_FIRST">
                            {t("receipt.analysisModes.visionFirst")}
                        </option>
                        <option value="OCR_ONLY">
                            {t("receipt.analysisModes.ocrOnly")}
                        </option>
                    </Choice>
                </label>
                <label className="mt-4 block">
                    <span className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                        {t("receipt.file")}
                    </span>
                    <input
                        type="file"
                        multiple={remaining > 1}
                        disabled={disabled || remaining === 0}
                        aria-describedby="receipt-photo-capacity"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(event) => {
                            onFilesChange(Array.from(event.target.files ?? []));
                            event.target.value = "";
                        }}
                        className="block w-full min-w-0 max-w-full cursor-pointer rounded-xl border border-slate-300 bg-white px-2 py-3 text-xs text-slate-600 file:mr-2 file:rounded-lg file:border-0 file:bg-orange-50 file:px-2 file:py-2 file:text-xs file:font-semibold file:text-orange-600 dark:border-white/10 dark:bg-black/30 dark:text-slate-300"
                    />
                </label>
                <p id="receipt-photo-capacity" className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                    {t("receipt.photoCapacity", { remaining, limit: RECEIPT_PHOTO_LIMIT })}
                </p>
                {receiptQueue.length > 0 && (
                    <ul
                        className="mt-3 grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2"
                        data-testid="receipt-file-queue"
                    >
                        {receiptQueue.map((item) => (
                            <ReceiptFileQueueItem
                                key={item.sourceImageId}
                                item={item}
                                reviewAssisted={reviewAssisted}
                                onCancel={onCancel}
                                onRetry={onRetry}
                                onRemove={onRemove}
                                onSelectRegion={setRegionSourceId}
                            />
                        ))}
                    </ul>
                )}
                {receiptAnalysisMessage && (
                    <p
                        role="status"
                        className="mt-3 rounded-xl bg-slate-100 px-3 py-2 text-xs text-slate-600 dark:bg-white/10 dark:text-slate-300"
                    >
                        {receiptAnalysisMessage}
                    </p>
                )}
                <button
                    type="button"
                    onClick={onAnalyzeReceipt}
                    disabled={!canAnalyzeReceipt || isAnalyzingReceipt}
                    className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-orange-500 px-4 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:bg-slate-300 dark:disabled:bg-slate-700"
                >
                    <Sparkles size={18} />
                    {isAnalyzingReceipt ? t("receipt.analyzing") : t("receipt.action")}
                </button>
            </div>
            {reviewAssisted && regionSource && (
                <ReceiptSourceRegionPicker
                    source={{
                        sourceImageId: regionSource.sourceImageId,
                        previewUrl: regionSource.previewUrl,
                        fileName: regionSource.file.name,
                        revision: regionSource.revision,
                    }}
                    onClose={closeRegionPicker}
                    onAdd={(region) => {
                        onAddMissingReceipt(
                            regionSource.sourceImageId,
                            regionSource.revision,
                            regionSource.file.name,
                            region,
                        );
                        closeRegionPicker();
                    }}
                />
            )}
        </div>
    );
}
