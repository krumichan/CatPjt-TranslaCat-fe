import type { InputHTMLAttributes } from "react";
import { authInputClass } from "./authFormStyles";

/** 레이블과 설명을 입력 요소에 연결하고 호출자가 전달한 입력 속성을 보존한다. */
export function AuthField({ label, hint, id, ...props }: InputHTMLAttributes<HTMLInputElement> & {
    label: string;
    hint?: string;
}) {
    return (
        <label className="block space-y-2 text-sm font-semibold text-slate-700 dark:text-slate-200" htmlFor={id}>
            <span>{label}</span>
            <input id={id} className={authInputClass} {...props} />
            {hint && (
                <span className="block text-xs font-normal leading-5 text-slate-500 dark:text-slate-400">
                    {hint}
                </span>
            )}
        </label>
    );
}
