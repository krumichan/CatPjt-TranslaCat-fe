"use client";

import { ask } from "@/components/common/PromptHost";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, FilePenLine, Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";

import { LanguageLearningPageLayout } from "@/components/language-learning/layout/LanguageLearningPageLayout";
import { useWebAiPlanPrerequisites } from "@/hooks/language-learning/useWebAiPlanPrerequisites";
import { useQuery } from "@/hooks/useQuery";
import { Link } from "@/navigation";
import { autoPracticeService, type PracticePlan, type PracticePlanInput } from "@/services/language-learning/autoPracticeService";

import { AutoPracticePlanEditor, quantityTotal } from "./AutoPracticePlanEditor";
import type { LearningPlanWorkspaceView } from "./LearningPlanWorkspace";
import { WebAiPlanPrerequisiteChecklist } from "./web-ai/WebAiPlanPrerequisiteChecklist";

const panel = "rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-900/85";
const button = "inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-black disabled:opacity-45";
const primary = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-black text-white hover:bg-blue-500 disabled:opacity-45";

type Draft = { id?: string; input: PracticePlanInput };

/** セッション境界内で自動出題プランの一覧と編集状態を管理する。 */
export function AccountPracticePlans({ owner, view }: { owner?: string; view: LearningPlanWorkspaceView }) {
    const t = useTranslations("LanguageLearning.autoPractice");
    const plans = useTranslations("LanguageLearning.learningPlans");
    const web = useTranslations("LanguageLearning.settings.webAi");
    const prerequisites = useWebAiPlanPrerequisites();
    const query = useQuery({
        keys: owner ? ["auto-practice-workspace", owner] as const : null,
        fetcher: autoPracticeService.workspace,
        config: { shouldRetryOnError: false, revalidateOnMount: true },
    });
    const [draft, setDraft] = useState<Draft | null>(null);
    const [pending, setPending] = useState(false);
    const [error, setError] = useState(false);
    const pendingAction = useRef(false);
    const handledRequest = useRef<number | null>(null);
    const frame = useRef<HTMLDivElement>(null);
    const editing = draft !== null;

    // 種類の選択後、設定と保存済み一覧の両方を確認して一度だけエディターを開く。
    useEffect(() => {
        const request = view.creationRequest;
        if (!query.data || !prerequisites.ready || request === null || handledRequest.current === request) return;
        let cancelled = false;
        queueMicrotask(() => {
            if (cancelled) return;
            handledRequest.current = request;
            setError(false);
            setDraft({ input: { name: "", studyTime: "18:00", enabled: false, areas: {} } });
        });
        return () => { cancelled = true; };
    }, [prerequisites.ready, query.data, view.creationRequest]);

    // モバイルは一覧から編集に切り替わるので、先頭の操作を見失わないようにする。
    useEffect(() => {
        if (editing && window.matchMedia("(max-width: 1279px)").matches) {
            frame.current?.scrollIntoView({ block: "start" });
        }
    }, [editing]);

    /** 保存や切り替えの重複クリックを無視し、元の応答後にサーバー状態を取り直す。 */
    async function mutatePlan(action: () => Promise<unknown>, closeEditor = false) {
        if (pendingAction.current) return;
        pendingAction.current = true;
        setPending(true);
        setError(false);
        try {
            await action();
            if (closeEditor) setDraft(null);
            await query.mutate((current) => current, true);
        } catch {
            setError(true);
        } finally {
            pendingAction.current = false;
            setPending(false);
        }
    }

    /** 初期表示の revision を保ち、編集リクエストの競合を検出できるようにする。 */
    function edit(plan: PracticePlan) {
        setError(false);
        setDraft({
            id: plan.id,
            input: {
                name: plan.name, studyTime: plan.studyTime, enabled: plan.enabled, revision: plan.revision,
                areas: plan.areas, schedule: plan.schedule,
            },
        });
    }

    /** 準備済みの問題を保つことを伝えたうえで、選択したプランだけを削除する。 */
    async function remove(plan: PracticePlan) {
        if (!await ask(t("confirmDelete", { name: plan.name }))) return;
        void mutatePlan(() => autoPracticeService.deletePlan(plan.id), draft?.id === plan.id);
    }

    /** 保存された日付を一覧にも示し、旧プランは毎日のまま表示する。 */
    function recurrenceLabel(plan: PracticePlan): string {
        const schedule = plan.schedule;
        if (!schedule || schedule.repeat === "DAILY") return web("recurrence.DAILY");

        const days = schedule.repeat === "WEEKLY"
            ? [...schedule.weekdays ?? []].sort((a, b) => a - b).map((day) => web(`weekday.${day}`))
            : [...schedule.monthDays ?? []].sort((a, b) => a - b).map((day) => web("monthDayValue", { day }));
        if (schedule.repeat === "MONTHLY" && schedule.includeLastDay) days.push(web("lastDayShort"));
        const repeat = web(`recurrence.${schedule.repeat}`);
        return days.length ? `${repeat} (${days.join(", ")})` : repeat;
    }

    const data = query.data;
    const canCreate = !!data && prerequisites.ready && !pending;

    return (
        <LanguageLearningPageLayout title={plans("title")} description={t("description")} compactOnMobile>
            <div ref={frame} className="scroll-mt-24 space-y-5 [--color-blue-600:#1677ff]" data-testid="auto-practice-plans">
                {!draft && view.navigation}
                {!draft && (
                    <div className={"xl:hidden " + panel}>
                        <h1 className="text-2xl font-black text-slate-950 dark:text-white">{plans("title")}</h1>
                        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{t("description")}</p>
                    </div>
                )}
                <Link href="/language-learning/settings"
                    className="inline-flex min-h-10 items-center gap-2 text-sm font-bold text-blue-700 dark:text-blue-300">
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />{web("back")}
                </Link>

                {owner && !prerequisites.ready && <section className={panel}>
                    <WebAiPlanPrerequisiteChecklist prerequisites={prerequisites} />
                </section>}
                {query.isLoading && <p role="status" className={panel}>{t("loading")}</p>}
                {!owner && <p className={panel}>{web("authRequired")}</p>}
                {(query.isError || error) && <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl bg-rose-50 p-4 text-sm text-rose-800 dark:bg-rose-500/10 dark:text-rose-200">
                    <p>{t("error")}</p>
                    {query.isError && <button type="button" onClick={() => void query.mutate()}
                        className="font-bold underline">{plans("retry")}</button>}
                </div>}
                {data && (
                    <div className={"grid items-start gap-5 " + (draft ? "xl:grid-cols-[18rem_minmax(0,1fr)] 2xl:grid-cols-[20rem_minmax(0,1fr)]" : "")}>
                        <aside data-testid="auto-practice-list" className={(draft ? "hidden xl:block " : "") + panel}>
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <h2 className="text-xl font-black text-slate-950 dark:text-white">
                                    {web("planListTitle", { count: data.plans.length })}
                                </h2>
                                {!draft && (
                                    <button type="button" disabled={!canCreate} onClick={view.onNewPlan} className={primary}>
                                        <Plus className="h-4 w-4" aria-hidden="true" />{web("newPlan")}
                                    </button>
                                )}
                            </div>

                            {data.plans.length === 0 ? (
                                <p className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-sm dark:border-slate-700 dark:bg-slate-800/35">
                                    {web("emptyTitle")}
                                </p>
                            ) : (
                                <div className={"mt-4 grid gap-3 " + (!draft ? "sm:grid-cols-2 lg:grid-cols-3" : "")}>
                                    {data.plans.map((plan) => (
                                        <article key={plan.id} className={"min-w-0 rounded-2xl border p-4 " +
                                            (draft?.id === plan.id ? "border-blue-400 bg-blue-50 dark:bg-blue-500/10"
                                                : "border-slate-200 bg-slate-50/70 dark:border-white/10 dark:bg-slate-800/45")}>
                                            <div className="flex items-start justify-between gap-2">
                                                <h3 className="min-w-0 break-words font-black text-slate-950 dark:text-white">{plan.name}</h3>
                                                <span className="shrink-0 rounded-full bg-blue-50 px-2 py-1 text-xs font-black text-blue-700 dark:bg-blue-500/15 dark:text-blue-200">
                                                    {web("questionCount", {
                                                        count: Object.values(plan.areas).reduce((sum, value) => sum + quantityTotal(value), 0),
                                                    })}
                                                </span>
                                            </div>
                                            <p className="mt-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                                                {recurrenceLabel(plan)} · {plan.studyTime} · {data.timezone}
                                            </p>
                                            <button type="button" aria-pressed={plan.enabled} aria-label={(plan.enabled ? plans("disable") : plans("enable")) + " " + plan.name}
                                                disabled={pending || (!plan.enabled && !prerequisites.ready)}
                                                onClick={() => void mutatePlan(() => autoPracticeService.savePlan({
                                                    name: plan.name, studyTime: plan.studyTime, enabled: !plan.enabled,
                                                    revision: plan.revision, areas: plan.areas, schedule: plan.schedule,
                                                }, plan.id), draft?.id === plan.id)}
                                                className="mt-2 min-h-8 rounded-full border border-blue-200 px-2.5 text-xs font-black text-blue-700 disabled:opacity-50 dark:border-blue-400/20 dark:text-blue-200">
                                                {plan.enabled ? t("active") : t("inactive")}
                                            </button>
                                            {plan.pauseReason === "INACTIVITY" && (
                                                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                                                    {t(!plan.schedule || plan.schedule.repeat === "DAILY"
                                                        ? "inactiveReason" : "inactiveScheduledReason")}
                                                </p>
                                            )}
                                            <div className="mt-3 flex flex-wrap gap-2">
                                                <button type="button" disabled={pending || !prerequisites.ready} onClick={() => edit(plan)} className={button + " border-slate-200 dark:border-white/10"}>
                                                    <FilePenLine className="h-3.5 w-3.5" aria-hidden="true" />{t("edit")}
                                                </button>
                                                <button type="button" disabled={pending} onClick={() => remove(plan)}
                                                    className={button + " border-rose-200 text-rose-700 dark:border-rose-400/20 dark:text-rose-300"}>
                                                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />{t("delete")}
                                                </button>
                                            </div>
                                        </article>
                                    ))}
                                </div>
                            )}
                        </aside>
                        {draft && (
                            <AutoPracticePlanEditor key={draft.id ?? "new"} draft={draft.input} workspace={data}
                                prerequisites={prerequisites} busy={pending}
                                onChange={(value) => setDraft({ ...draft, input: value })}
                                onSave={() => void mutatePlan(() => autoPracticeService.savePlan(draft.input, draft.id), true)}
                                onClose={() => setDraft(null)} />
                        )}
                    </div>
                )}
            </div>
        </LanguageLearningPageLayout>
    );
}
