import { Choice } from "@/components/common/Choice";
import { useTranslations } from "next-intl";
import { DIRECT_INPUT_VALUE, inputClassName, selectClassName } from "./constants";
import TransactionField from "./TransactionField";

import type { CategoryOptionsStatus } from "@/types/accountBookReceiptReview";

type Props = {
    id: string;
    value: string;
    directValue: string;
    categoryNames: string[];
    status: CategoryOptionsStatus;
    error?: string | null;
    disabled?: boolean;
    onChange: (value: string) => void;
    onDirectChange: (value: string) => void;
    onRetry?: () => void;
};

/** 保存値・直接入力・取得状態を受け取り、カテゴリ変更と再取得の操作を親に伝える。
 * 一覧にない保存済みカテゴリも表示を維持する。
 */
export default function TransactionCategoryField({
    id,
    value,
    directValue,
    categoryNames,
    status,
    error,
    disabled,
    onChange,
    onDirectChange,
    onRetry,
}: Props) {
    const t = useTranslations("AccountBook.detail.transactionModal");

    // 現在の選択を先に確定し、候補の取得中でも保存値や直接入力を見失わないようにする。
    const isDirect = value === DIRECT_INPUT_VALUE;
    const savedValue =
        value && value !== DIRECT_INPUT_VALUE && !categoryNames.includes(value)
            ? value
            : null;

    // 入力エラーを優先して読み上げ対象を選び、エラーがないときだけ取得状態に結び付ける。
    const describedBy = error ? `${id}-error` : status !== "ready" ? `${id}-status` : undefined;

    // 保存値・候補一覧・直接入力の順で表示し、既存値と新規入力の経路を両方残す。
    return (
        <TransactionField
            id={id}
            label={t("fields.category")}
            required
            error={error}
        >
            <Choice
                id={id}
                value={value}
                disabled={disabled || status === "loading"}
                aria-invalid={Boolean(error)}
                aria-describedby={describedBy}
                onChange={(event) => onChange(event.target.value)}
                className={selectClassName}
            >
                <option value="">
                    {t("options.categoryNotSelected")}
                </option>
                {savedValue && (
                    <option value={savedValue}>{savedValue} · {t("options.savedValue")}</option>
                )}
                {categoryNames.map((category) => (
                    <option
                        key={category}
                        value={category}
                    >
                        {category}
                    </option>
                ))}
                <option value={DIRECT_INPUT_VALUE}>
                    {t("options.directInput")}
                </option>
            </Choice>
            {isDirect && (
                <input
                    id={`${id}-direct`}
                    value={directValue}
                    disabled={disabled}
                    aria-invalid={Boolean(error)}
                    aria-describedby={describedBy}
                    onChange={(event) => onDirectChange(event.target.value)}
                    placeholder={t("placeholders.directCategoryName")}
                    maxLength={50}
                    className={`${inputClassName} mt-3`}
                />
            )}
            {status !== "ready" && (
                <div
                    id={`${id}-status`}
                    className="mt-2 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400"
                >
                    <span>
                        {t(`categoryStatus.${status}`)}
                    </span>
                    {status === "error" && onRetry && (
                        <button
                            type="button"
                            onClick={onRetry}
                            className="font-semibold text-orange-600 underline underline-offset-2 dark:text-orange-300"
                        >
                            {t("categoryStatus.retry")}
                        </button>
                    )}
                </div>
            )}
        </TransactionField>
    );
}
