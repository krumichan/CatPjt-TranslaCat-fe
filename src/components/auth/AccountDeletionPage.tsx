"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { signIn, signOut, useSession } from "next-auth/react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";

import { Link } from "@/navigation";
import { identityErrorCode } from "@/services/identityClient";
import type { AccountAuthentication } from "@/types/auth";
import { captureDeletionReceipt, DELETION_RECEIPT_KEY, deletionCallback, newDeletionReceipt, parseDeletionStatus } from "@/features/account-deletion/contracts";
import type { DeletionReceipt, DeletionStatus } from "@/features/account-deletion/contracts";

import { deletionRequest } from "@/features/account-deletion/request";

const button = "min-h-12 rounded-xl bg-orange-500 px-5 py-3 font-bold text-white disabled:cursor-not-allowed disabled:opacity-40";
const secondary = "min-h-12 rounded-xl border border-slate-300 px-5 py-3 font-bold disabled:opacity-40 dark:border-white/20";
const card = "space-y-4 rounded-3xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-slate-900";

// 서버 응답은 허용한 사전 키로 제한한다. 원문이나 쿼리 값은 표시하지 않는다.
function deletionError(code: string) {
    if (["ACCOUNT_DELETION_UNAVAILABLE", "ACCOUNT_DELETION_SERVICES_UNAVAILABLE"].includes(code)) return "unavailable";
    if (code.includes("MISMATCH")) return "mismatch";
    if (code.includes("REAUTH") || code.includes("PROOF") || code.includes("EXPIRED")) return "expired";
    if (code.includes("CREDENTIAL") || code.includes("PASSWORD")) return "invalidPassword";
    if (code.includes("GOOGLE")) return "invalidGoogle";
    if (code.includes("RATE") || code.includes("LIMIT")) return "limited";
    return "unknown";
}

/** 현재 언어의 안내와 함께 확인된 소유자·재인증·영수증에만 삭제 절차를 연결한다. */
export default function AccountDeletionPage() {
    const { data: session, status: authentication } = useSession();
    const locale = useLocale();
    const t = useTranslations("Auth.deletion");
    const query = useSearchParams();
    const [receipt, setReceipt] = useState<DeletionReceipt | null>(null);
    const [storageReady, setStorageReady] = useState(false);
    const [account, setAccount] = useState<AccountAuthentication | null>(null);
    const [proofReady, setProofReady] = useState(false);
    const [proofAccount, setProofAccount] = useState<string | null>(null);
    const [status, setStatus] = useState<DeletionStatus | null>(null);
    const [password, setPassword] = useState("");
    const [confirmation, setConfirmation] = useState("");
    const [agreed, setAgreed] = useState(false);
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const mounted = useRef(true);
    const receiptRef = useRef<DeletionReceipt | null>(null);
    const receiptVersion = useRef(0);
    const [confirmForget, setConfirmForget] = useState(false);
    const owner = session?.user.publicId ?? null;
    const ownerRef = useRef(owner);
    ownerRef.current = owner;

    useEffect(() => {
        mounted.current = true;
        try {
            // 앱에서 전달한 상태 조회 증명은 어떤 로그인 redirect보다 먼저 URL에서 제거한다.
            const fragment = window.location.hash;
            if (fragment) window.history.replaceState(null, "", window.location.pathname + window.location.search);
            const restored = captureDeletionReceipt(window.sessionStorage, fragment);
            receiptRef.current = restored;
            ++receiptVersion.current;
            setReceipt(restored);
            setStorageReady(true);
        } catch (failure) {
            if (failure instanceof Error && failure.message === "DELETION_RECEIPT_CONFLICT") {
                const previous = captureDeletionReceipt(window.sessionStorage, "");
                receiptRef.current = previous;
                ++receiptVersion.current;
                setReceipt(previous); setStorageReady(true);
                setError("conflict");
            } else {
                setError("storage");
            }
        }
        return () => { mounted.current = false; };
    }, []);

    useEffect(() => {
        if (!owner || authentication !== "authenticated") return;
        let active = true;
        void Promise.all([
            deletionRequest<AccountAuthentication>("/api/account/details"),
            deletionRequest<{ ready: boolean }>("/api/account-deletion/proof/status", {}),
        ]).then(([details, proof]) => {
            if (!active || ownerRef.current !== owner) return;
            setAccount(details);
            setProofAccount(owner);
            setProofReady(proof.ready === true);
        }).catch(() => { if (active) setError("noAuth"); });
        return () => { active = false; };
    }, [owner, authentication]);

    // 탭에 먼저 보존한 영수증의 요청 번호가 바뀔 때만 이전 응답을 무효화한다.
    const saveReceipt = (next: DeletionReceipt) => {
        window.sessionStorage.setItem(DELETION_RECEIPT_KEY, JSON.stringify(next));
        if (receiptRef.current?.operationId !== next.operationId) ++receiptVersion.current;
        receiptRef.current = next;
        setReceipt(next);
    };

    // 수신한 처리 상태가 현재 영수증과 일치할 때만 화면과 로그인 상태를 갱신한다.
    const checkStatus = useCallback(async (target: DeletionReceipt) => {
        const version = receiptVersion.current;
        const result = parseDeletionStatus(await deletionRequest("/api/account-deletion/status", {
            operationId: target.operationId, receiptSecret: target.receiptSecret,
        }), target.operationId);
        if (!mounted.current || receiptVersion.current !== version
            || receiptRef.current?.operationId !== target.operationId) return;
        setStatus(result);
        setError(null);
        // 삭제 접수 확인 뒤에만 현재 웹 세션을 지운다. 네트워크 오류를 접수 성공으로 추측하지 않는다.
        if (ownerRef.current === target.expectedPublicId) await signOut({ redirect: false });
    }, []);

    useEffect(() => {
        if (!receipt?.submitted || status?.status === "COMPLETED") return;
        let active = true;
        let timer: ReturnType<typeof setTimeout> | undefined;
        // 탭이 보일 때만 상태를 조회한다. 삭제 요청 자체는 다시 전송하지 않는다.
        const poll = async () => {
            if (document.visibilityState !== "visible") { timer = setTimeout(poll, 15000); return; }
            try { await checkStatus(receipt); }
            catch { /* 응답 유실 뒤 404/일시 장애는 접수 여부 미확정으로 남기고 원문은 표시하지 않는다. */ }
            if (active) timer = setTimeout(poll, 15000);
        };
        void poll();
        return () => { active = false; clearTimeout(timer); };
    }, [receipt, status?.status, checkStatus]);

    // 비밀번호 또는 연결된 Google 계정으로 현재 사용자에게만 재인증을 요청한다.
    const identify = async (google: boolean) => {
        if (!owner || busy) return;
        const expected = owner;
        setBusy(true); setError(null);
        try {
            if (!receipt) saveReceipt(newDeletionReceipt(expected));
            if (google) {
                await deletionRequest("/api/account-deletion/proof/google/start", { locale });
                if (ownerRef.current !== expected || !mounted.current) return;
                await signIn("google", { callbackUrl: `/${locale}/account-deletion` });
            } else {
                await deletionRequest("/api/account-deletion/proof/password", { password });
                if (ownerRef.current === expected && mounted.current) { setProofReady(true); setProofAccount(expected); }
            }
        } catch (failure) {
            if (mounted.current) setError(deletionError(identityErrorCode(failure)));
        } finally {
            if (mounted.current) { setPassword(""); setBusy(false); }
        }
    };

    // 계정·재인증·동의·입력값을 대조한 뒤 같은 영수증에 삭제를 요청한다.
    const submit = async () => {
        if (!receipt || busy || !owner || receipt.expectedPublicId !== owner || !agreed
            || confirmation !== owner || !proofReady || proofAccount !== owner) return;
        const version = receiptVersion.current;
        const targetOwner = owner;
        setBusy(true); setError(null);
        try {
            // 세션이 즉시 폐기되거나 응답이 유실되어도 조회할 수 있도록 증명을 먼저 보존한다.
            const submitted = { ...receipt, submitted: true };
            saveReceipt(submitted);
            const result = await deletionRequest("/api/account-deletion/request", { ...submitted, confirmation: "DELETE_ACCOUNT" });
            const accepted = parseDeletionStatus(result, receipt.operationId);
            if (!mounted.current || receiptVersion.current !== version
                || receiptRef.current?.operationId !== receipt.operationId) return;
            setStatus(accepted);
            setProofReady(false);
            setConfirmation("");
            if (ownerRef.current === targetOwner) await signOut({ redirect: false });
        } catch (failure) {
            if (mounted.current && receiptVersion.current === version) {
                const code = identityErrorCode(failure);
                setProofReady(false);
                setError(deletionError(code));
                // 서버가 접수 전 거절을 명확히 돌려준 경우에만 같은 영수증으로 본인 확인부터 다시 시작한다.
                if (["ACCOUNT_DELETION_UNAVAILABLE", "ACCOUNT_DELETION_SERVICES_UNAVAILABLE", "ACCOUNT_DELETION_ACCOUNT_MISMATCH",
                    "REAUTHENTICATION_REQUIRED", "AUTH_PROOF_INVALID_OR_EXPIRED", "ACCOUNT_DELETION_INVALID_INPUT"].includes(code)) {
                    saveReceipt({ ...receipt, submitted: false });
                }
            }
        } finally {
            if (mounted.current) setBusy(false);
        }
    };

    // 영수증으로 현재 처리 상태만 조회한다.
    const manualStatus = async () => {
        if (!receipt || busy) return;
        setBusy(true); setMessage(null);
        try { await checkStatus(receipt); }
        catch { setMessage("noStatus"); }
        finally { if (mounted.current) setBusy(false); }
    };

    // 사용자의 확인 후 이 탭의 조회 정보만 지운다.
    const forgetReceipt = async () => {
        if (busy) return;
        setBusy(true);
        try {
            // 기기 조회 정보만 제거한다. 접수된 서버 작업은 취소·재전송하지 않는다.
            window.sessionStorage.removeItem(DELETION_RECEIPT_KEY);
            ++receiptVersion.current;
            receiptRef.current = null;
            setReceipt(null); setStatus(null); setProofReady(false); setProofAccount(null);
            setPassword(""); setConfirmation(""); setAgreed(false); setError(null);
            setConfirmForget(false); setStorageReady(true);
            setMessage("cleared");
            await deletionRequest("/api/account-deletion/proof/cancel", {}).catch(() => undefined);
        } catch {
            setError("noClear");
        } finally { if (mounted.current) setBusy(false); }
    };

    const callback = receipt && status ? deletionCallback(receipt) : null;
    const sameAccount = !receipt || receipt.expectedPublicId === owner;
    const googleResult = query.get("google");

    return <main className="mx-auto max-w-2xl space-y-6 px-4 py-12 text-slate-800 dark:text-slate-100">
        <p className="font-black text-orange-500">TranslaCat</p>
        <h1 className="text-3xl font-black">{t("title")}</h1>
        <section className={card}>
            <h2 className="text-lg font-bold">{t("removedTitle")}</h2>
            <p className="text-sm leading-6">{t("removed")}</p>
            <h2 className="text-lg font-bold">{t("retainedTitle")}</h2>
            <ul className="list-disc space-y-2 pl-5 text-sm leading-6">
                <li>{t("chat")}</li>
                <li>{t("ledger")}</li>
                <li>{t("reports")}</li>
            </ul>
            <p className="rounded-xl bg-red-50 p-3 text-sm font-medium leading-6 text-red-900 dark:bg-red-950 dark:text-red-100">
                {t("irreversible")}
            </p>
            <p className="text-sm leading-6">{t("receipt")}</p>
        </section>
        {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-800 dark:bg-red-950 dark:text-red-200">{t(error)}</p>}
        {googleResult && googleResult !== "reauthenticated" && <p role="alert">{t(deletionError(googleResult))}</p>}
        {message && <p role="status">{t(message)}</p>}
        {status ? <section className={card}>
            <h2 className="text-xl font-bold">{status.status === "COMPLETED" ? t("completed") : t("pending")}</h2>
            <p className="text-sm leading-7">{status.status === "PENDING" ? t("pendingInfo") : t("completeInfo")}</p>
            <p className="break-all text-xs text-slate-500">{t("reference", { id: status.operationId })}</p>
            {status.status === "PENDING" && <button className={secondary} disabled={busy} onClick={() => void manualStatus()}>{t("refresh")}</button>}
            {callback && <a className={button + " inline-flex items-center"} href={callback}>{t("backApp")}</a>}
        </section> : <section className={card}>
            {receipt?.submitted && <div className="space-y-3 rounded-xl bg-amber-50 p-4 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
                <p>{t("submitted")}</p>
                <button className={secondary} disabled={busy} onClick={() => void manualStatus()}>{t("check")}</button>
            </div>}
            {authentication === "loading" && <p role="status">{t("loading")}</p>}
            {authentication === "unauthenticated" && !receipt?.submitted && <>
                <p>{t("loginInfo")}</p>
                <button className={button} disabled={!storageReady || busy} onClick={() => {
                    setBusy(true);
                    void deletionRequest("/api/account/google/cancel", {}).then(() => signIn(undefined, { callbackUrl: `/${locale}/account-deletion` })).catch(() => { setBusy(false); setError("noLogin"); });
                }}>{t("login")}</button>
            </>}
            {authentication === "authenticated" && !receipt?.submitted && <>
                <p className="break-all font-bold">{t("current", { id: owner ?? "" })}</p>
                {!sameAccount ? <div className="space-y-3">
                    <p role="alert">{t("different", { id: receipt?.expectedPublicId ?? "" })}</p>
                    <button className={secondary} disabled={busy} onClick={() => {
                        setBusy(true);
                        void deletionRequest("/api/account-deletion/proof/cancel", {})
                            .then(() => signOut({ callbackUrl: `/${locale}/account-deletion` }))
                            .catch(() => { setBusy(false); setError("noSwitch"); });
                    }}>{t("switch")}</button>
                </div> : <>
                    <h2 className="text-xl font-bold">{t("verify")}</h2>
                    {account?.googleLinked && <button className={secondary} disabled={busy || !storageReady} onClick={() => void identify(true)}>{t("google")}</button>}
                    {account?.hasPassword && <form onSubmit={event => { event.preventDefault(); void identify(false); }} className="space-y-3">
                        <label className="block space-y-2"><span>{t("password")}</span><input type="password" autoComplete="current-password" maxLength={256} value={password} onChange={event => setPassword(event.target.value)} className="w-full rounded-xl border border-slate-300 bg-transparent p-3" disabled={busy} /></label>
                        <button className={secondary} disabled={busy || !password || !storageReady}>{t("verifyPassword")}</button>
                    </form>}
                    {proofReady && proofAccount === owner && <p role="status">{t("verified")}</p>}
                    <label className="flex items-start gap-3 text-sm leading-6"><input type="checkbox" checked={agreed} disabled={busy} onChange={event => setAgreed(event.target.checked)} className="mt-1 h-5 w-5 shrink-0" /><span>{t("consent")}</span></label>
                    <label className="block space-y-2 text-sm"><span>{t("confirmId")}</span><input value={confirmation} onChange={event => setConfirmation(event.target.value)} autoComplete="off" spellCheck={false} disabled={busy} className="w-full rounded-xl border border-slate-300 bg-transparent p-3" /></label>
                    <p id="deletion-summary" className="text-sm font-semibold text-red-800 dark:text-red-200">
                        {t("summary")}
                    </p>
                    <button
                        className="min-h-12 w-full rounded-xl bg-red-700 px-5 py-3 font-bold text-white disabled:opacity-40"
                        aria-describedby="deletion-summary"
                        disabled={busy || !agreed || !owner || confirmation !== owner
                            || !receipt || !proofReady || proofAccount !== owner || !storageReady}
                        onClick={() => void submit()}
                    >
                        {busy ? t("busy") : t("submit")}
                    </button>
                </>}
            </>}
        </section>}
        {(receipt || !storageReady) && <section className={card}>
            {!confirmForget ? <button className={secondary} disabled={busy} onClick={() => setConfirmForget(true)}>{t("forget")}</button> : <>
                <p className="text-sm leading-7">{t("forgetWarning")}</p>
                <div className="flex flex-wrap gap-3">
                    <button className={secondary} disabled={busy} onClick={() => setConfirmForget(false)}>{t("keep")}</button>
                    <button className={secondary} disabled={busy} onClick={() => void forgetReceipt()}>{t("forgetConfirmed")}</button>
                </div>
            </>}
        </section>}
        <Link href="/settings/account" className="inline-block py-3 text-sm underline">{t("settings")}</Link>
    </main>;
}
