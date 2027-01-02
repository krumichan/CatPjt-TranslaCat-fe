import { createPortal } from "react-dom";
import type { ReactNode, RefObject } from "react";
import { useReceiptReviewModal } from "@/hooks/account-book/detail/receipt/useReceiptReviewModal";
import { GuideHelpLink } from "@/components/common/GuideHelpLink";

type Props = {
    title: string;
    children: ReactNode;
    returnFocusRef: RefObject<HTMLElement | null>;
    onClose: () => void;
};

/** 元ページ上に領収書の確認内容を表示する。閉じ方と復帰先の要素は呼び出し元が渡す。 */
export default function ReceiptReviewModal({ title, children, returnFocusRef, onClose }: Props) {
    // ポータルを描画する前に、閉じる操作と元のフォーカス位置を同じダイアログ参照に結び付ける。
    const dialogRef = useReceiptReviewModal({ returnFocusRef, onClose });

    return createPortal(
        <div className="tc-modal-root fixed inset-0 z-[10000] flex items-end justify-center p-0 sm:items-center sm:p-6">
            <button
                type="button"
                aria-label={title}
                onClick={onClose}
                className="tc-shade absolute inset-0 bg-black/60 backdrop-blur-sm"
            />
            <div
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby="receipt-review-modal-title"
                tabIndex={-1}
                className="tc-dialog tc-wide relative z-10 flex max-h-[100dvh] min-h-0 w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white p-3 shadow-2xl sm:max-h-[calc(100dvh-3rem)] sm:rounded-2xl sm:p-5 dark:border-white/10 dark:bg-zinc-900"
            >
                <div className="mb-2 flex shrink-0 items-center justify-between gap-2">
                    <h3
                        id="receipt-review-modal-title"
                        className="min-w-0 text-sm font-bold text-slate-900 dark:text-white"
                    >
                        {title}
                    </h3>
                    <GuideHelpLink topic="account-books/receipt-review" />
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[max(0.5rem,env(safe-area-inset-bottom))]">
                    {children}
                </div>
            </div>
        </div>,
        document.body,
    );
}
