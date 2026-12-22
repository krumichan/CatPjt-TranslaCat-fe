"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { useTranslations } from "next-intl";

import { resolveLearningDate } from "@/features/language-learning/common/learningDate";
import { createIdempotencyKey } from "@/features/language-learning/listening/idempotency";
import { useQuery } from "@/hooks/useQuery";
import { Link, useRouter } from "@/navigation";
import { getApiErrorCode } from "@/services/common/responseParser";
import { autoPracticeService, type PreparedPractice } from "@/services/language-learning/autoPracticeService";
import { dailyWritingService } from "@/services/language-learning/dailyWritingService";
import { listeningService } from "@/services/language-learning/listeningService";
import { readingVocabularyService } from "@/services/language-learning/readingVocabularyService";
import type { ListeningLearningMode, ListeningTaskType } from "@/types/language-learning/listening";

const tasksByMode: Record<ListeningLearningMode, ListeningTaskType[]> = {
    DICTATION: ["DICTATION", "INTERPRETATION"],
    COMPREHENSION: ["COMPREHENSION"],
    SUMMARY: ["SUMMARY"],
};
const preparing = new Set(["PENDING", "CLAIMED", "QUEUED", "GENERATING"]);
const playable = new Set(["READY", "PARTIAL"]);
const failed = new Set(["FAILED", "PARTIAL"]);
type ListeningOpenError = {
    jobId: number;
    message: "listeningActiveConflict" | "listeningNotOpen" | "listeningOpenFailed";
    resumeSessionId?: number;
};

const actionClass = "rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-600";

/** 失敗した既存セットだけを、該当する学習領域の生成 API に戻す。 */
function retryGenerationFor(job: PreparedPractice) {
    if (!failed.has(job.state)) return null;
    if (job.resourceId == null) {
        return job.canRetryReservation ? () => autoPracticeService.retryReservation(job.id) : null;
    }

    // LL の公開 ID は負の値を含むため、ゼロと不正な値だけを拒否する。
    const setId = Number(job.resourceId);
    if (!Number.isSafeInteger(setId) || setId === 0) return null;
    if (job.area.startsWith("READING_")) return () => readingVocabularyService.retryGeneration(setId);
    if (job.area.startsWith("WRITING_")) return () => dailyWritingService.retryGeneration(setId);
    return null;
}

/** UTC の公開・繰越時刻を学習者が設定した時間帯で表示する。 */
function localTime(value: string, timezone: string) {
    return new Intl.DateTimeFormat("en-GB", { timeZone: timezone, hour: "2-digit", minute: "2-digit" })
        .format(new Date(value));
}

/** サーバーから保存済み問題だけを読み、準備済みセットを既存の学習画面につなぐ。 */
export function PreparedPracticePanel() {
    const t = useTranslations("LanguageLearning.autoPractice");
    const labels = useTranslations("LanguageLearning.settings.webAi");
    const listening = useTranslations("LanguageLearning.listening.modeSelector");
    const owner = useSession().data?.user?.publicId;
    const router = useRouter();
    const archiveGroup = useId();
    const [archiveOpen, setArchiveOpen] = useState(false);
    const [archiveDate, setArchiveDate] = useState<string | null>(null);
    const [pending, setPending] = useState(false);
    const [listeningError, setListeningError] = useState<ListeningOpenError | null>(null);
    const openingListening = useRef(false);
    const [manualPending, setManualPending] = useState(false);
    const [error, setError] = useState(false);
    const [now, setNow] = useState(() => new Date());
    const [retryingJob, setRetryingJob] = useState<number | null>(null);
    const retryRequest = useRef<number | null>(null);
    const start = useRef<{ setId: number; key: string } | null>(null);
    const query = useQuery({
        keys: owner ? ["auto-practice-workspace", owner] as const : null,
        fetcher: autoPracticeService.workspace,
        config: {
            shouldRetryOnError: false,
            revalidateOnMount: true,
            refreshInterval: (data) => data?.jobs.some(
                (job) => preparing.has(job.state) || job.state === "LOCKED" || job.state === "EVALUATING",
            ) ? 15_000 : data?.plans.some((plan) => plan.enabled) ? 60_000 : 0,
        },
    });
    // 日付をまたいだ画面でも、学習者の時間帯で表示を切り替える。
    useEffect(() => {
        const refreshDate = () => setNow(new Date());
        const timer = window.setInterval(refreshDate, 30_000);
        window.addEventListener("focus", refreshDate);
        return () => {
            window.clearInterval(timer);
            window.removeEventListener("focus", refreshDate);
        };
    }, []);

    const jobs = query.data?.jobs.filter((job) => job.state !== "COMPLETED") ?? [];
    if (!jobs.length && !query.data?.plans.some((plan) => plan.enabled)) return null;

    const timezone = query.data?.timezone ?? "UTC";
    const today = resolveLearningDate(timezone, now);
    const manual = query.data?.manual?.learningDate === today ? query.data.manual : null;
    const groups = [
        { key: "today", title: t("todayTitle"), jobs: jobs.filter((job) => job.learningDate === today) },
        { key: "previous", title: t("previousTitle"), jobs: jobs.filter((job) => job.learningDate < today) },
        { key: "upcoming", title: t("upcomingTitle"), jobs: jobs.filter((job) => job.learningDate > today) },
    ];

    /** サーバーが確定した回で表示を更新し、再読込だけで追加予約を送らない。 */
    async function prepareManually() {
        if (manualPending) return;
        setManualPending(true);
        setError(false);
        try {
            const view = await autoPracticeService.prepareManually();
            await query.mutate(view, false);
        } catch {
            setError(true);
        } finally {
            setManualPending(false);
        }
    }

    /** 同じクリックを重ねず、既存セットの再開後にサーバーの一覧を読み直す。 */
    async function retryFailedSet(job: PreparedPractice) {
        const retry = retryGenerationFor(job);
        if (!retry || retryRequest.current !== null) return;

        retryRequest.current = job.id;
        setRetryingJob(job.id);
        setError(false);

        try {
            await retry();
            await query.mutate();
        } catch {
            setError(true);
        } finally {
            retryRequest.current = null;
            setRetryingJob(null);
        }
    }

    /** セッション開始が衝突したら再開先を取得する。別の日のセットにはリンクだけを表示する。 */
    async function recoverListeningStart(job: PreparedPractice, setId: number, failure: unknown) {
        const code = getApiErrorCode(failure);
        if (code !== "LISTENING_ACTIVE_SESSION_EXISTS") {
            if (code === "AUTO_PRACTICE_NOT_OPEN") {
                await query.mutate().catch(() => undefined);
            }
            setListeningError({
                jobId: job.id,
                message: code === "AUTO_PRACTICE_NOT_OPEN" ? "listeningNotOpen" : "listeningOpenFailed",
            });
            return;
        }

        // 他の画面で同じセットを開始していれば、そのセッションを開く。
        const [statuses, active] = await Promise.all([
            listeningService.getTodayStatus().catch(() => []),
            listeningService.getActiveSession().catch(() => null),
        ]);
        const activeSession = active?.session?.status === "IN_PROGRESS" ? active.session : null;
        const todaySession = statuses.find((status) =>
            status.dailySetId === setId && status.latestSessionStatus === "IN_PROGRESS",
        );
        const sessionId = todaySession?.latestSessionId
            ?? (activeSession?.dailySetId === setId ? activeSession.sessionId : null);
        if (sessionId != null) {
            router.push(`/language-learning/listening/session/${sessionId}`);
            return;
        }

        // 別日のセッションは同じ形式の場合だけ再開先として表示する。
        const otherSet = activeSession
            ? await listeningService.getDailySet(activeSession.dailySetId).catch(() => null)
            : null;
        setListeningError({
            jobId: job.id,
            message: "listeningActiveConflict",
            resumeSessionId: otherSet && job.area === `LISTENING_${otherSet.learningMode}`
                ? activeSession?.sessionId : undefined,
        });
    }

    /** 準備済みのセットを開始する。同じセットを再送する場合は開始キーを使い回す。 */
    async function openListening(job: PreparedPractice) {
        const setId = Number(job.resourceId);
        if (pending || openingListening.current || job.resourceId == null || !Number.isSafeInteger(setId) || setId === 0) {
            return;
        }

        openingListening.current = true;
        setPending(true);
        setError(false);
        setListeningError(null);
        try {
            const set = await listeningService.getDailySet(setId);
            if (set.readyItemCount < 1) throw new Error("Listening set is unavailable.");
            if (start.current?.setId !== setId) {
                start.current = { setId, key: createIdempotencyKey("prepared-listening") };
            }
            const session = await listeningService.createSession({
                dailySetId: setId,
                selectedTaskTypes: tasksByMode[set.learningMode],
                idempotencyKey: start.current.key,
            });
            router.push(`/language-learning/listening/session/${session.sessionId}`);
        } catch (failure) {
            await recoverListeningStart(job, setId, failure);
            setPending(false);
        } finally {
            openingListening.current = false;
        }
    }

    /** 保存済みの問題を開き、通常のスピーキング画面で解答する。 */
    async function openSpeaking(job: PreparedPractice) {
        if (pending || !Number.isSafeInteger(job.id) || job.id < 1) return;
        setPending(true);
        setError(false);
        try {
            const { sessionId } = await autoPracticeService.startSpeaking(job.id);
            router.push(`/language-learning/speaking/${sessionId}`);
        } catch {
            setPending(false);
            setError(true);
        }
    }

    /** 各回に保存された状態と、同じ回を開く操作を表示する。 */
    function renderJob(job: PreparedPractice, showDate = true) {
        const evaluating = job.state === "EVALUATING";
        const retrying = retryingJob === job.id;
        const canPlay = !retrying && playable.has(job.state) && job.resourceId != null;
        const canRetry = retryGenerationFor(job) !== null;
        const blockedStructure = job.state === "BLOCKED" && job.reason === "READING_B5_STRUCTURE_DEFERRED";
        const writingType = job.area.replace("WRITING_", "");
        return (
            <li key={job.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                    <p className="font-bold text-slate-900 dark:text-white">{labels(`areas.${job.area}`)}</p>
                    <p className="text-sm text-slate-500">
                        {showDate && `${job.learningDate} · `}{job.state === "LOCKED" && job.availableAt
                            ? t("opensAt", { time: localTime(job.availableAt, timezone) })
                            : evaluating ? t("evaluationInProgress")
                                : retrying || preparing.has(job.state) ? t("preparing")
                                    : job.state === "PARTIAL" && canPlay ? t("partial")
                                        : canPlay ? t("ready")
                                            : blockedStructure ? t("structureB5Unavailable") : t("unavailable")}
                    </p>
                    {job.requestedDate && job.requestedDate !== job.learningDate && (
                        <p className="text-sm text-slate-500">{t("movedToNextDay")}</p>
                    )}
                </div>
                {canPlay && job.area.startsWith("WRITING_") && <Link className={actionClass}
                    href={`/language-learning/writing?preparedDate=${job.learningDate}&preparedType=${writingType}`}>
                    {t("open")}
                </Link>}
                {canPlay && job.area.startsWith("READING_") && <Link className={actionClass}
                    href={`/language-learning/reading/session/${job.resourceId}`}>
                    {t("open")}
                </Link>}
                {canPlay && job.area.startsWith("LISTENING_") && <button type="button"
                    className={actionClass} disabled={pending} onClick={() => void openListening(job)}>
                    {t("open")}
                </button>}
                {canRetry && <button type="button" className={actionClass} disabled={retryingJob !== null}
                    onClick={() => void retryFailedSet(job)}>
                    {t(retrying ? "preparing" : "retryFailedSet")}
                </button>}
                {listeningError?.jobId === job.id && (
                    <div role="alert" className="basis-full text-sm text-rose-600 dark:text-rose-300">
                        <p>{t(listeningError.message)}</p>
                        {listeningError.message !== "listeningNotOpen" && (
                            <Link className="mt-1 inline-block font-semibold underline"
                                href={listeningError.resumeSessionId != null
                                    ? `/language-learning/listening/session/${listeningError.resumeSessionId}`
                                    : "/language-learning/listening"}>
                                {listeningError.resumeSessionId != null ? listening("resume") : t("listeningOpenPage")}
                            </Link>
                        )}
                    </div>
                )}
                {canPlay && (job.area === "SPEAKING_GUIDED" || job.area === "SPEAKING_READ_ALOUD") && (
                    <button type="button" className={actionClass} disabled={pending}
                        onClick={() => void openSpeaking(job)}>
                        {t("open")}
                    </button>
                )}
            </li>
        );
    }

    return (
        <section className="space-y-3 rounded-3xl border border-blue-200 bg-white p-4 sm:p-6 dark:border-slate-700 dark:bg-[#192c3f]" data-testid="prepared-practice">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-bold">{t("preparedTitle")}</h2>
                <Link className={actionClass} href="/language-learning/settings/plans?mode=translacat">{t("title")}</Link>
            </div>
            {error && <p role="alert" className="text-sm text-rose-600">{t("error")}</p>}
            {groups.map(({ key, title, jobs: groupJobs }) => {
                if (key !== "today" && groupJobs.length === 0) return null;
                if (key === "previous") {
                    // 日付ごとにまとめ、一度に開ける日を一つに制限する。
                    const byDate = new Map<string, PreparedPractice[]>();
                    for (const job of groupJobs) {
                        const day = byDate.get(job.learningDate);
                        if (day) day.push(job);
                        else byDate.set(job.learningDate, [job]);
                    }

                    return (
                        <section key={key} aria-label={title}
                            className="border-t border-slate-200 pt-3 dark:border-slate-700">
                            <div className="flex items-center gap-3">
                                <h3 className="flex-1 font-semibold">
                                    <button type="button" aria-expanded={archiveOpen} aria-controls={archiveGroup}
                                        onClick={() => setArchiveOpen((open) => !open)}
                                        className="flex w-full items-center gap-2 rounded-lg py-1 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500">
                                        {title}
                                        <ChevronDown aria-hidden="true" className={archiveOpen ? "h-4 w-4 rotate-180" : "h-4 w-4"} />
                                    </button>
                                </h3>
                                <span className="shrink-0 text-sm text-slate-500 dark:text-slate-400">
                                    {t("previousCount", { count: groupJobs.length })}
                                </span>
                            </div>
                            <div id={archiveGroup} hidden={!archiveOpen} className="mt-2 max-h-96 space-y-1 overflow-y-auto overscroll-contain">
                                {Array.from(byDate.entries()).sort(([first], [second]) => second.localeCompare(first)).map(([date, day]) => (
                                    <div key={date} className="rounded-lg bg-slate-100 px-3 dark:bg-white/5">
                                        <button type="button" aria-expanded={archiveDate === date}
                                            aria-controls={`${archiveGroup}-${date}`}
                                            onClick={() => setArchiveDate((current) => current === date ? null : date)}
                                            className="flex w-full items-center gap-2 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500">
                                            <ChevronDown aria-hidden="true" className={archiveDate === date ? "h-4 w-4" : "h-4 w-4 -rotate-90"} />
                                            <time dateTime={date} className="font-medium">{date}</time>
                                            <span className="ml-auto text-slate-500 dark:text-slate-400">
                                                {t("previousCount", { count: day.length })}
                                            </span>
                                        </button>
                                        <ul id={`${archiveGroup}-${date}`} hidden={archiveDate !== date}
                                            className="divide-y divide-slate-200 border-t border-slate-200 dark:divide-slate-700 dark:border-slate-700">
                                            {day.map((job) => renderJob(job, false))}
                                        </ul>
                                    </div>
                                ))}
                            </div>
                        </section>
                    );
                }
                return (
                    <section key={key} aria-label={title}
                        className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-700">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <h3 className="font-semibold">{title}</h3>
                            {key === "today" && manual && (
                                <button type="button" className={actionClass} disabled={manualPending}
                                    onClick={() => void prepareManually()}>
                                    {t(manualPending ? "preparing" : "manualStart")}
                                </button>
                            )}
                        </div>
                        {key === "today" && manual?.rolloverAt && (
                            <p className="text-sm text-slate-500">
                                {t("manualCutoff", { time: localTime(manual.rolloverAt, timezone) })}
                            </p>
                        )}
                        {groupJobs.length === 0 ? (
                            <p className="text-sm text-slate-500">{t("empty")}</p>
                        ) : (
                            <ul className="divide-y divide-slate-200 dark:divide-slate-700">
                                {groupJobs.map((job) => renderJob(job))}
                            </ul>
                        )}
                    </section>
                );
            })}
        </section>
    );
}
