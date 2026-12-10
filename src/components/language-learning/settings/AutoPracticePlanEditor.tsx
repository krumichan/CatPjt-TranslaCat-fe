import { useState, type FormEvent } from "react";
import { ArrowLeft, BookOpen, ChevronDown, Clock3, Globe2, Headphones, Languages, Mic, PenLine, Save, Tags } from "lucide-react";
import { useTranslations } from "next-intl";

import { WEB_AI_AREA_GROUPS } from "@/features/language-learning/web-ai";
import { useLanguageOptions } from "@/hooks/useLanguageOptions";
import type { WebAiPlanPrerequisites } from "@/hooks/language-learning/useWebAiPlanPrerequisites";
import { Link } from "@/navigation";
import type { PracticeArea, PracticePlanInput, PracticeQuantity, PracticeWorkspace } from "@/services/language-learning/autoPracticeService";
import { AutoPracticeRepeatFields } from "./AutoPracticeRepeatFields";

const difficulties = ["easy", "standard", "hard"] as const;
const blank: PracticeQuantity = { easy: 0, standard: 0, hard: 0 };
const groupIcons = { WRITING: PenLine, READING: BookOpen, LISTENING: Headphones, SPEAKING: Mic } as const;
const panel = "min-w-0 rounded-2xl border border-slate-200 bg-white p-4 dark:border-blue-300/15 dark:bg-[#172a41] sm:p-5";
const input = "h-11 min-w-0 rounded-xl border border-slate-200 bg-white px-3 text-sm font-bold text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200 dark:border-blue-300/20 dark:bg-[#102135] dark:text-white dark:focus:ring-blue-500/20";

interface Props {
    draft: PracticePlanInput;
    workspace: PracticeWorkspace;
    prerequisites: WebAiPlanPrerequisites;
    busy: boolean;
    onChange: (input: PracticePlanInput) => void;
    onSave: () => void;
    onClose: () => void;
}

/** 保存済みデータで省略されるゼロも含めて問題数を合計する。 */
export function quantityTotal(value?: PracticeQuantity) {
    return (value?.easy ?? 0) + (value?.standard ?? 0) + (value?.hard ?? 0);
}

/** 自動出題で保存できる日課・出題数と、共通設定から使う言語とキーワードを表示する。 */
export function AutoPracticePlanEditor({ draft, workspace, prerequisites, busy, onChange, onSave, onClose }: Props) {
    const t = useTranslations("LanguageLearning.autoPractice");
    const web = useTranslations("LanguageLearning.settings.webAi");
    const plans = useTranslations("LanguageLearning.learningPlans");
    const { setting, keywords, ready } = prerequisites;
    const origin = setting?.originLanguage ?? "";
    const learning = setting?.learningLanguage ?? "";
    const feedback = setting?.feedbackLanguage ?? origin;
    const languages = useLanguageOptions([origin, learning, feedback].filter(Boolean));
    const schedule = draft.schedule ?? { repeat: "DAILY" as const };
    const repeatReady = schedule.repeat === "DAILY"
        || (schedule.repeat === "WEEKLY" ? !!schedule.weekdays?.length : !!schedule.monthDays?.length || schedule.includeLastDay);
    const groups = WEB_AI_AREA_GROUPS.map((group) => ({
        ...group, areas: group.areas.filter((area) => area !== "SPEAKING_FREE"),
    })).filter((group) =>
        group.areas.some((area) => workspace.availableAreas.includes(area) || draft.areas[area]),
    );
    const [activeDomain, setActiveDomain] = useState(() =>
        groups.find((group) => group.areas.some((area) => draft.areas[area]))?.domain ?? groups[0]?.domain,
    );
    const currentGroup = groups.find((group) => group.domain === activeDomain) ?? groups[0];

    // 種類別上限と分野全体の上限は、タブを切り替えても全体で判定する。
    const total = Object.values(draft.areas).reduce((sum, value) => sum + quantityTotal(value), 0);
    const writingTotal = WEB_AI_AREA_GROUPS[0].areas.reduce((sum, area) => sum + quantityTotal(draft.areas[area]), 0);
    const speakingTotal = quantityTotal(draft.areas.SPEAKING_GUIDED) + quantityTotal(draft.areas.SPEAKING_READ_ALOUD);
    const overLimit = writingTotal > workspace.writingLimit
        || (workspace.speakingLimit !== undefined && speakingTotal > workspace.speakingLimit)
        || workspace.availableAreas.some((area) => quantityTotal(draft.areas[area]) > workspace.limits[area]);
    const unavailable = WEB_AI_AREA_GROUPS.some((group) => group.areas.some((area) =>
        quantityTotal(draft.areas[area]) > 0 && !workspace.availableAreas.includes(area),
    ));
    const canSave = ready && !busy && !!draft.name.trim() && !!draft.studyTime
        && repeatReady && total > 0 && !overLimit && !unavailable;

    /** 分野を選ぶと標準 1 問で初期化し、選択を外すとその分野の内訳を削除して変更案を親へ渡す。 */
    function selectArea(area: PracticeArea, checked: boolean) {
        // 現在の入力を複製して、変更した分野だけを新しい編集案へ反映する。
        const areas = { ...draft.areas };
        if (checked) areas[area] = { ...blank, standard: 1 };
        else delete areas[area];

        // 完成した内訳を一度渡すので、親は他の分野を保ったまま合計を再計算できる。
        onChange({ ...draft, areas });
    }

    /** タブや表示幅を変えても選択済みの別の難易度と分野を保持する。 */
    function updateQuantity(area: PracticeArea, difficulty: keyof PracticeQuantity, count: number) {
        const next = { ...blank, ...draft.areas[area], [difficulty]: count };
        onChange({ ...draft, areas: { ...draft.areas, [area]: next } });
    }

    /** 検証済みのプランだけを親の保存処理に渡す。 */
    function submit(event: FormEvent) {
        event.preventDefault();
        if (canSave) onSave();
    }

    return (
        <form onSubmit={submit} data-testid="auto-practice-editor" className="min-w-0 space-y-3">
            <header className={panel + " flex items-center gap-3 scroll-mt-24"}>
                <button type="button" disabled={busy} onClick={onClose} aria-label={web("backToPlans")}
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-slate-200 dark:border-white/10">
                    <ArrowLeft className="h-5 w-5" aria-hidden="true" />
                </button>
                <h2 className="min-w-0 truncate text-xl font-black text-slate-950 dark:text-white">
                    {draft.name.trim() || web("editorTitle")}
                </h2>
            </header>

            <fieldset disabled={busy || !ready} className="min-w-0 space-y-3">
                <section className={panel} aria-labelledby="auto-plan-basics">
                    <h3 id="auto-plan-basics" className="flex items-center gap-2 text-sm font-black text-slate-950 dark:text-white">
                        <Languages className="h-4 w-4 text-blue-500" aria-hidden="true" />{web("basicsTitle")}
                    </h3>
                    <label className="mt-3 grid gap-1 text-xs font-bold text-slate-600 dark:text-slate-300">
                        {t("name")}
                        <input className={input} required maxLength={100} value={draft.name}
                            onChange={(event) => onChange({ ...draft, name: event.target.value })} />
                    </label>
                    <dl className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 dark:bg-[#102135]">
                        {([["originLanguage", origin], ["learningLanguage", learning], ["feedbackLanguage", feedback]] as const)
                            .map(([field, code]) => (
                                <div key={field} className="min-w-0">
                                    <dt className="text-xs text-slate-500 dark:text-slate-400">{web(field)}</dt>
                                    <dd className="truncate text-sm font-black text-slate-900 dark:text-white">
                                        {languages.find((language) => language.code === code)?.label ?? (code || "—")}
                                    </dd>
                                </div>
                            ))}
                    </dl>
                </section>

                <section className={panel} aria-labelledby="auto-plan-repeat">
                    <h3 id="auto-plan-repeat" className="text-lg font-black text-slate-950 dark:text-white">{web("scheduleTitle")}</h3>
                    <div className="mt-4 grid gap-3 lg:grid-cols-2">
                        <AutoPracticeRepeatFields schedule={schedule} onChange={(value) => onChange({ ...draft, schedule: value })} />
                        <div className="space-y-2 rounded-xl bg-slate-50 p-2.5 dark:bg-[#102135]">
                            <label className="flex min-h-11 flex-wrap items-center gap-2.5 text-sm font-bold">
                                <Clock3 className="h-4 w-4 text-slate-500" aria-hidden="true" />
                                {t("time")}
                                <input type="time" className={input + " ml-auto flex-1 tabular-nums"} required value={draft.studyTime}
                                    onChange={(event) => onChange({ ...draft, studyTime: event.target.value })} />
                            </label>
                            <dl className="flex items-center gap-2.5 px-1 text-xs text-slate-600 dark:text-slate-300">
                                <dt className="flex items-center gap-2"><Globe2 className="h-4 w-4" aria-hidden="true" />{web("timezone")}</dt>
                                <dd className="ml-auto font-bold">{workspace.timezone}</dd>
                            </dl>
                        </div>
                    </div>
                </section>

                <section className={panel} aria-labelledby="auto-plan-areas">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                            <h3 id="auto-plan-areas" className="text-lg font-black text-slate-950 dark:text-white">{web("areasTitle")}</h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400">{web("areasDescription")}</p>
                        </div>
                        <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-black text-blue-700 dark:bg-blue-500/15 dark:text-blue-200">
                            {web("questionCount", { count: total })}
                        </span>
                    </div>
                    <div className="mt-4 grid auto-cols-fr grid-flow-col gap-1.5" role="group" aria-label={web("domainLabel")}>
                        {groups.map((group) => {
                            const Icon = groupIcons[group.domain];
                            const selected = currentGroup?.domain === group.domain;
                            return (
                                <button key={group.domain} type="button" aria-pressed={selected}
                                    onClick={() => setActiveDomain(group.domain)}
                                    className={"flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-lg border px-1.5 text-xs font-black sm:text-sm "
                                        + (selected
                                            ? "border-blue-600 bg-blue-600 text-white"
                                            : "border-slate-200 bg-slate-50 text-slate-700 dark:border-blue-300/15 dark:bg-[#20364e] dark:text-slate-200")}>
                                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                                    <span className="truncate">{web("domains." + group.domain)}</span>
                                </button>
                            );
                        })}
                    </div>
                    {currentGroup && (
                        <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 dark:border-blue-300/15">
                            <div className="grid grid-cols-[minmax(0,1fr)_repeat(3,minmax(2.5rem,3.75rem))] gap-1.5
                                bg-slate-50 px-2.5 py-2 text-xs font-bold text-slate-500 dark:bg-[#20364e] dark:text-slate-300 sm:gap-2">
                                <span>{web("domainLabel")}</span>
                                {difficulties.map((difficulty) => <span key={difficulty} className="text-center">{t(difficulty)}</span>)}
                            </div>
                            {currentGroup.areas.map((area) => {
                                const label = web("areas." + area);
                                const selected = draft.areas[area];
                                const available = workspace.availableAreas.includes(area) && workspace.limits[area] > 0;
                                return (
                                    <div key={area} className="grid grid-cols-[minmax(0,1fr)_repeat(3,minmax(2.5rem,3.75rem))]
                                        items-center gap-1.5 border-t border-slate-100 px-2.5 py-2 dark:border-blue-300/10 sm:gap-2">
                                        <label className="flex min-w-0 items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100 sm:text-sm">
                                            <input type="checkbox" className="h-4 w-4 shrink-0 accent-blue-600"
                                                checked={!!selected} disabled={!available && !selected}
                                                onChange={(event) => selectArea(area, event.target.checked)} />
                                            <span className="min-w-0 break-words">{label}</span>
                                        </label>
                                        {difficulties.map((difficulty) => (
                                            <input key={difficulty} type="number" min={0} max={workspace.limits[area]}
                                                step={1} inputMode="numeric" className={input + " w-full px-1 text-center disabled:opacity-45"}
                                                disabled={!selected || !available} aria-label={label + " " + t(difficulty)}
                                                value={selected?.[difficulty] ?? 0}
                                                onChange={(event) => updateQuantity(area, difficulty, event.target.valueAsNumber || 0)} />
                                        ))}
                                    </div>
                                );
                            })}
                        </div>
                    )}
                    <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{t("limitsHelp")}</p>
                    {(overLimit || unavailable) && <p role="alert" className="mt-2 text-sm text-rose-700 dark:text-rose-300">
                        {overLimit ? t("overLimit") : plans("unavailableArea")}
                    </p>}
                </section>

                <details className={panel + " group"}>
                    <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-black [&::-webkit-details-marker]:hidden">
                        <Tags className="h-4 w-4 text-blue-500" aria-hidden="true" />{plans("keywordsTitle")}
                        <ChevronDown className="ml-auto h-4 w-4 group-open:rotate-180" aria-hidden="true" />
                    </summary>
                    <ul className="mt-3 flex flex-wrap gap-2">
                        {keywords?.candidates.map(({ key, text }) => (
                            <li key={key} className="rounded-full bg-blue-50 px-3 py-1 text-xs dark:bg-blue-500/15">{text}</li>
                        ))}
                    </ul>
                    <Link href="/language-learning/settings#learning-keywords"
                        className="mt-3 inline-flex min-h-9 items-center text-xs font-bold text-blue-700 dark:text-blue-300">
                        {plans("manageKeywords")}
                    </Link>
                </details>
            </fieldset>

            <footer className={panel + " flex flex-wrap items-center justify-between gap-3"}>
                <label className="flex min-h-10 items-center gap-2 text-sm font-bold">
                    <input type="checkbox" className="h-4 w-4 accent-blue-600" checked={draft.enabled} disabled={busy || !ready}
                        onChange={(event) => onChange({ ...draft, enabled: event.target.checked })} />
                    {t("activate")}
                </label>
                <div className="ml-auto flex flex-wrap gap-2">
                    <button type="button" disabled={busy} onClick={onClose} className="min-h-11 rounded-lg border px-4 text-sm font-bold">{t("cancel")}</button>
                    <button type="submit" disabled={!canSave} className="flex min-h-11 items-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-black text-white hover:bg-blue-500 disabled:opacity-50">
                        <Save className="h-4 w-4" aria-hidden="true" />{t("save")}
                    </button>
                </div>
            </footer>
        </form>
    );
}
