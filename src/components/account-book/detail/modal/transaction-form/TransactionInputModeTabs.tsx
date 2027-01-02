import { useTranslations } from "next-intl";
import { InputMode } from "@/types/accountBookTransactionForm";

type TransactionInputModeTabsProps = {
    inputMode: InputMode;
    compact?: boolean;
    onChange: (mode: InputMode) => void;
};

/** 現在の入力方式を表示し、手入力・領収書の選択を呼び出し元に伝える。 */
export default function TransactionInputModeTabs({
    inputMode,
    compact = false,
    onChange,
}: TransactionInputModeTabsProps) {
    const t = useTranslations("AccountBook.detail.transactionModal");

    return (
        <div className={`tc-tabs shrink-0 ${compact ? "mb-2 sm:mb-5" : "mb-5"}`}>
            <button
                type="button"
                aria-pressed={inputMode === "MANUAL"}
                onClick={() => onChange("MANUAL")}
                className={`rounded-xl px-4 text-sm font-semibold transition ${compact ? "py-2 sm:py-3" : "py-3"} ${inputMode === "MANUAL"
                    ? "bg-white text-orange-500 shadow-sm dark:bg-zinc-800"
                    : "text-slate-500 hover:text-orange-500 dark:text-slate-400"
                    }`}
            >
                {t("inputMode.manual")}
            </button>

            <button
                type="button"
                aria-pressed={inputMode === "RECEIPT"}
                onClick={() => onChange("RECEIPT")}
                className={`rounded-xl px-4 text-sm font-semibold transition ${compact ? "py-2 sm:py-3" : "py-3"} ${inputMode === "RECEIPT"
                    ? "bg-white text-orange-500 shadow-sm dark:bg-zinc-800"
                    : "text-slate-500 hover:text-orange-500 dark:text-slate-400"
                    }`}
            >
                {t("inputMode.receipt")}
            </button>
        </div>
    );
}
