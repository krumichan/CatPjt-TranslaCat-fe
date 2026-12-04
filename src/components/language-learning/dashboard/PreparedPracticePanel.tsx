"use client";

import { useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { useTranslations } from "next-intl";

import { resolveLearningDate } from "@/features/language-learning/common/learningDate";
import { createIdempotencyKey } from "@/features/language-learning/listening/idempotency";
import { useQuery } from "@/hooks/useQuery";
import { Link, useRouter } from "@/navigation";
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
    const owner = useSession().data?.user?.publicId;
    const router = useRouter();
    const [pending, setPending] = useState(false);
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

    /** 音源まで準備済みのセットだけを使い、同じ開始操作を安全に再送できるようにする。 */
    async function openListening(job: PreparedPractice) {
        const setId = Number(job.resourceId);
        if (pending || job.resourceId == null || !Number.isSafeInteger(setId) || setId === 0) return;
        setPending(true);
        setError(false);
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
        } catch {
            setPending(false);
            setError(true);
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
    function renderJob(job: PreparedPractice) {
        const evaluating = job.state === "EVALUATING";
        const retrying = retryingJob === job.id;
        const canPlay = !retrying && playable.has(job.state) && job.resourceId != null;
        const canRetry = retryGenerationFor(job) !== null;
        const blockedStructure = job.state === "BLOCKED" && job.reason === "READING_B5_STRUCTURE_DEFERRED";
        const writingType = job.area.replace("WRITING_", "");
        return (
            <li key={job.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
                <div>
                    <p className="font-semibold">{labels(`areas.${job.area}`)}</p>
                    <p className="text-sm text-slate-500">
                        {job.learningDate} · {job.state === "LOCKED" && job.availableAt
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
        <section className="space-y-3 rounded-2xl border border-slate-200 p-5 dark:border-slate-700" data-testid="prepared-practice">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-bold">{t("preparedTitle")}</h2>
                <Link className={actionClass} href="/language-learning/settings/plans?mode=translacat">{t("title")}</Link>
            </div>
            {error && <p role="alert" className="text-sm text-rose-600">{t("error")}</p>}
            {groups.map(({ key, title, jobs: groupJobs }) => {
                if (key !== "today" && groupJobs.length === 0) return null;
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
                                {groupJobs.map(renderJob)}
                            </ul>
                        )}
                    </section>
                );
            })}
        </section>
    );
}
