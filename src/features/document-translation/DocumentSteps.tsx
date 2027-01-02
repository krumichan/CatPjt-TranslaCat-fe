import { Check, CircleAlert, Download, FileUp, Languages } from "lucide-react";

import type { DocumentTranslationCopy } from "./messages";

type Props = {
    copy: DocumentTranslationCopy;
    stage: "upload" | "translate" | "receive" | "delivered";
    blocked?: boolean;
};

/** 서버가 확인한 단계만 완료 처리한다. 파일 전달 이후에도 기기에 저장됐다고 표시하지 않는다. */
export function DocumentSteps({ copy, stage, blocked = false }: Props) {
    const steps = ["upload", "translate", "receive"] as const;
    const icons = [FileUp, Languages, Download];
    const current = stage === "delivered" ? steps.length : steps.indexOf(stage);

    return (
        <ol aria-label={copy.stage} className="flex items-center justify-between gap-1 border-b-4 border-[var(--tc-soft)] pb-3 text-sm font-semibold">
            {steps.map((key, index) => {
                const complete = index < current;
                const attention = blocked && index === current;
                const Icon = icons[index];
                const color = attention ? "text-amber-700 dark:text-amber-300"
                    : index <= current ? "text-[var(--tc-green)]" : "text-[var(--tc-muted)]";

                return (
                    <li
                        key={key}
                        aria-current={index === current ? "step" : undefined}
                        className={`flex min-h-10 flex-wrap items-center justify-center gap-1 rounded-xl px-1 py-2 text-center ${color}`}
                    >
                        {complete ? <Check aria-hidden="true" className="size-4" />
                            : attention ? <CircleAlert aria-hidden="true" className="size-4" />
                                : <Icon aria-hidden="true" className="size-5" />}
                        {copy.steps[key]}
                    </li>
                );
            })}
        </ol>
    );
}
