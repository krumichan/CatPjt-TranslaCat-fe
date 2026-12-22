import { Check, CircleAlert } from "lucide-react";

import type { DocumentTranslationCopy } from "./messages";

type Props = {
    copy: DocumentTranslationCopy;
    stage: "upload" | "translate" | "receive" | "delivered";
    blocked?: boolean;
};

/** 서버가 확인한 단계만 완료 처리한다. 파일 전달 이후에도 기기에 저장됐다고 표시하지 않는다. */
export function DocumentSteps({ copy, stage, blocked = false }: Props) {
    const steps = ["upload", "translate", "receive"] as const;
    const current = stage === "delivered" ? steps.length : steps.indexOf(stage);

    return (
        <ol aria-label={copy.stage} className="grid grid-cols-3 gap-1.5 text-xs font-bold sm:gap-2 sm:text-sm">
            {steps.map((key, index) => {
                const complete = index < current;
                const attention = blocked && index === current;
                const color = complete
                    ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200"
                    : attention
                        ? "bg-amber-50 text-amber-900 dark:bg-amber-900/50 dark:text-amber-200"
                        : index === current
                            ? "bg-indigo-100 text-indigo-800 dark:bg-indigo-900/60 dark:text-indigo-200"
                            : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300";

                return (
                    <li
                        key={key}
                        aria-current={index === current ? "step" : undefined}
                        className={`flex min-h-10 flex-wrap items-center justify-center gap-1 rounded-xl px-1 py-2 text-center ${color}`}
                    >
                        {complete ? <Check aria-hidden="true" className="size-4" />
                            : attention ? <CircleAlert aria-hidden="true" className="size-4" />
                                : <span aria-hidden="true">{index + 1}</span>}
                        {copy.steps[key]}
                    </li>
                );
            })}
        </ol>
    );
}
