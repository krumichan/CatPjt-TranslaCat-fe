type Props = {
    label: string;
    value: string | number | null | undefined;
};

/** 필드의 라벨과 값을 설명 목록 행으로 표시한다. null·undefined·빈 문자열은 숨기며 숫자 0은 표시한다. */
export default function TransactionDetailRow({ label, value }: Props) {
    if (value == null || value === "")
        return null;

    return (
        <div className="min-w-0">
            <dt className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {label}
            </dt>
            <dd className="mt-1 break-words text-sm font-medium text-slate-900 dark:text-white">
                {value}
            </dd>
        </div>
    );
}
