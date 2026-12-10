import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

interface LearningMyPageCardProps {
    id?: string;
    title: string;
    description: string;
    icon: LucideIcon;
    action: ReactNode;
    help?: ReactNode;
    children?: ReactNode;
}

export const learningMyPageActionClass =
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 " +
    "text-sm font-bold text-white transition hover:bg-blue-500 focus-visible:outline-2 " +
    "focus-visible:outline-offset-2 focus-visible:outline-blue-500 disabled:cursor-not-allowed disabled:opacity-45";

/** マイページ項目の見出し、補足情報、操作を描画する。補足と操作の内容やイベント処理は呼び出し元が渡す。 */
export function LearningMyPageCard({
    id,
    title,
    description,
    icon: Icon,
    action,
    help,
    children,
}: LearningMyPageCardProps) {
    return (
        <section id={id} className="flex min-w-0 scroll-mt-36 flex-col gap-4 rounded-2xl border border-slate-200 p-5
            shadow-sm bg-white dark:border-slate-800 dark:bg-slate-900 sm:p-6">
            <div className="flex min-w-0 items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl
                    bg-blue-50 text-blue-700 dark:bg-blue-400/10 dark:text-blue-200">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                    <div className="flex items-start gap-2">
                        <h2 className="text-lg font-black text-slate-950 dark:text-white">{title}</h2>
                        {help}
                    </div>
                    <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-300">{description}</p>
                </div>
            </div>
            {children}
            <div className="mt-auto">{action}</div>
        </section>
    );
}
