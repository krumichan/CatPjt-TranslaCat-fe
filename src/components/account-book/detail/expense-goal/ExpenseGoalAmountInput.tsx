import { CurrencyCode } from "@/types/accountBook";
import { formatDecimalInput } from "@/utils/account-book/decimalInput";

type ExpenseGoalAmountInputProps = {
    currencyCode: CurrencyCode;
    value: string;
    placeholder: string;
    onChange: (value: string) => void;
};

/** 통화 코드를 붙인 목표 금액 입력을 표시한다. 입력 콜백에는 정수부 구분자를 적용하고 소수 자릿수를 유지한 문자열을 전달한다. */
export default function ExpenseGoalAmountInput({
    currencyCode,
    value,
    placeholder,
    onChange,
}: ExpenseGoalAmountInputProps) {
    return (
        <div className="flex overflow-hidden rounded-xl border border-slate-300 bg-slate-50 focus-within:border-orange-400 focus-within:ring-2 focus-within:ring-orange-200 dark:border-white/10 dark:bg-black/30 dark:focus-within:ring-orange-500/20">
            <div className="flex shrink-0 items-center whitespace-nowrap border-r border-slate-300 px-4 text-sm font-bold text-slate-500 dark:border-white/10 dark:text-slate-300">
                {currencyCode}
            </div>

            <input
                type="text"
                inputMode="decimal"
                value={value}
                onChange={(event) => {
                    onChange(formatDecimalInput(event.target.value));
                }}
                placeholder={placeholder}
                className="min-w-0 flex-1 bg-transparent px-4 py-3 text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-white"
            />
        </div>
    );
}
