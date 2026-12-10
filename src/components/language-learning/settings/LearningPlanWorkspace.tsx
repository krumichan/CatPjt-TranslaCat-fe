"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { CalendarDays, Globe2 } from "lucide-react";
import { useTranslations } from "next-intl";

import { AutoPracticePlans } from "./AutoPracticePlans";
import { WebAiScheduleSettingsPage } from "./web-ai/WebAiScheduleSettingsPage";

type PlanMode = "web" | "translacat";

export interface LearningPlanWorkspaceView {
    navigation: ReactNode;
    onNewPlan: () => void;
    creationRequest: number | null;
}

/** 공통 메뉴에서 계획 종류를 전환하고, 종류를 고른 뒤 해당 편집기를 연다. */
export function LearningPlanWorkspace({ initialMode = "web" }: { initialMode?: PlanMode }) {
    const t = useTranslations("LanguageLearning.learningPlans");
    const [mode, setMode] = useState<PlanMode>(initialMode);
    const [choosing, setChoosing] = useState(false);
    const [creationRequest, setCreationRequest] = useState<number | null>(null);
    const sequence = useRef(0);
    const picker = useRef<HTMLElement>(null);

    // 一覧の下にある作成ボタンを押しても、方式の選択肢を見失わないようにする。
    useEffect(() => {
        if (choosing) picker.current?.scrollIntoView({ block: "nearest" });
    }, [choosing]);

    /** 指定の一覧へ切り替え、作成を選んだ場合だけ子の編集画面に一度限りの要求番号を渡す。 */
    function select(nextMode: PlanMode, create: boolean) {
        setMode(nextMode);
        setChoosing(false);

        // 移動先を決めてから要求を公開し、一覧の切り替えだけなら前回の作成要求を消す。
        setCreationRequest(create ? ++sequence.current : null);
    }

    const navigation = (
        <div className="space-y-3">
            <div className="grid max-w-md grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-[#102135]"
                role="group" aria-label={t("method")}>
                {(["web", "translacat"] as const).map((item) => (
                    <button key={item} type="button" aria-pressed={mode === item} onClick={() => select(item, false)}
                        className={`min-h-11 rounded-lg px-2 text-sm font-bold transition focus-visible:outline-2
                            focus-visible:outline-blue-500 ${mode === item
                                ? "bg-blue-600 text-white"
                                : "text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-white/5"}`}>
                        {t(item)}
                    </button>
                ))}
            </div>
            {choosing && (
                <section ref={picker} aria-label={t("choose")} data-testid="learning-plan-method-picker"
                    className="rounded-2xl border border-blue-200 bg-blue-50 p-4 dark:border-blue-400/25
                        dark:bg-[#172a41]">
                    <h2 className="font-black text-slate-950 dark:text-white">{t("choose")}</h2>
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                        {(["web", "translacat"] as const).map((item) => {
                            const Icon = item === "web" ? Globe2 : CalendarDays;
                            return (
                                <button key={item} type="button" onClick={() => select(item, true)}
                                    className="flex min-h-14 items-center gap-3 rounded-xl border border-blue-200
                                        bg-white px-3 text-left text-sm text-slate-800 hover:border-blue-500
                                        focus-visible:outline-2 focus-visible:outline-blue-500
                                        dark:border-blue-400/25 dark:bg-[#102135] dark:text-white">
                                    <Icon className="h-5 w-5 shrink-0 text-blue-500" aria-hidden="true" />
                                    <span>
                                        <span className="block font-black">{t(item)}</span>
                                        <span className="block text-xs text-slate-600 dark:text-slate-300">
                                            {t(item === "web" ? "webHelp" : "translacatHelp")}
                                        </span>
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                </section>
            )}
        </div>
    );
    const view: LearningPlanWorkspaceView = {
        navigation, onNewPlan: () => setChoosing(true), creationRequest,
    };

    return mode === "web" ? <WebAiScheduleSettingsPage workspace={view} /> : <AutoPracticePlans workspace={view} />;
}
