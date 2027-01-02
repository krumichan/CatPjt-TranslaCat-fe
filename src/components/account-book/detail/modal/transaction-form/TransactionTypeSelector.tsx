import { selectClassName } from "./constants";
import { useTranslations } from "next-intl";
import { TransactionType } from "@/types/accountBook";

type TransactionTypeSelectorProps = {
    type: TransactionType;
    onChange: (type: TransactionType) => void;
    disabled?: boolean;
};

/** 支出・収入の選択状態を表示する。換算済みの明細では選択を無効にする。 */
export default function TransactionTypeSelector({
    type,
    onChange,
    disabled,
}: TransactionTypeSelectorProps) {
    const t = useTranslations("AccountBook.detail.transactionModal");

    return (
        <label className="block text-sm font-semibold">
            <span className="mb-2 block">{t("fields.type")} <span aria-hidden>*</span></span>
            <select
                className={selectClassName}
                aria-label={t("fields.type")}
                value={type}
                disabled={disabled}
                onChange={event => onChange(event.target.value === "INCOME" ? "INCOME" : "EXPENSE")}
            >
                <option value="EXPENSE">{t("type.expense")}</option>
                <option value="INCOME">{t("type.income")}</option>
            </select>
        </label>
    );
}
