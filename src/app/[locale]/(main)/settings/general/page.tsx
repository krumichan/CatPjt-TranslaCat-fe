"use client";

import { ArrowDown, ArrowLeft, ArrowUp, Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { artwork, decodeHome, shortcuts, swapShortcuts, type HomePreferences } from "@/components/service-select/homeModel";
import { Mascot } from "@/components/service-select/Mascot";
import { ServiceArt } from "@/components/service-select/ServiceArt";
import { useHome } from "@/components/service-select/useHome";
import { Link } from "@/navigation";

/** 설정은 현재 계정의 이 브라우저에만 저장한다. 이동 버튼은 키보드로도 순서를 바꿀 수 있다. */
export default function HomeSettingsPage() {
    const t = useTranslations("Navigation");
    const { key, prefs, order, update } = useHome();
    const [failed, setFailed] = useState(false);

    /** 브라우저가 저장을 거부하면 선택 표시를 바꾸지 않고 실패를 알린다. */
    function apply(patch: Partial<HomePreferences>) {
        setFailed(!update(patch));
    }

    // 상단에 고정된 번역 버튼은 정렬 목록에서만 제외한다.
    const visible = order.filter((id) =>
        prefs.mode !== "translate" || (id !== "voice" && id !== "cameraTranslation"),
    );

    return (
        <div className="tc-workspace b-general">
            <Link href="/" className="inline-flex items-center gap-2 py-2 text-sm">
                <ArrowLeft size={16} /> {t("home")}
            </Link>
            <header className="b-edit-summary">
                <h1 className="my-3 text-2xl font-extrabold">{t("prefs")}</h1>
                <button type="button" className="tc-btn b-small" disabled={!key}
                    onClick={() => apply({ ...decodeHome(null), motion: true, recent: prefs.recent })}>
                    {t("panel.restore")}
                </button>
            </header>
            <p className="mb-5 text-sm text-slate-600 dark:text-slate-300">{t("device")}</p>
            {failed && <p role="alert">{t("unavailable")}</p>}
            <fieldset className="tc-panel mb-6">
                <legend className="mb-2 font-semibold">{t("catStyle")}</legend>
                <div className="tc-tabs">
                    {(["white", "ink"] as const).map((mascot) => (
                        <button key={mascot} type="button" disabled={!key}
                            aria-pressed={prefs.mascot === mascot} onClick={() => apply({ mascot })}>
                            {t(mascot === "white" ? "catWhite" : "catInk")}
                        </button>
                    ))}
                </div>
                <div className="b-cat-example">
                    <Mascot scene="settings" variant={prefs.mascot} className="h-20 w-24" />
                    <Link className="tc-btn tc-fill" href="/">{t("home")}</Link>
                </div>
                <label className="b-row mt-3">
                    {t("panel.animate")}
                    <input className="b-toggle" type="checkbox" role="switch" disabled={!key}
                        checked={prefs.motion !== false}
                        onChange={(event) => apply({ motion: event.target.checked })} />
                </label>
            </fieldset>
            <div role="group" aria-label={t("chooseHome")} className="grid grid-cols-2 gap-3">
                {(["resume", "translate"] as const).map((mode) => (
                    <button key={mode} aria-pressed={prefs.mode === mode} disabled={!key}
                        data-testid={`home-mode-${mode}`} onClick={() => apply({ mode })}
                        className="tc-pick rounded-2xl border-2 border-slate-300 p-3 aria-pressed:border-blue-500 aria-pressed:bg-blue-500/10 disabled:opacity-50">
                        <span className="flex justify-center gap-1">
                            {mode === "resume" ? <ServiceArt name="station" className="h-24 w-full" /> : (
                                <>
                                    <ServiceArt name="focus-photo" className="h-24 w-1/2 rounded-xl bg-sky-100 dark:bg-sky-950" />
                                    <ServiceArt name="focus-audio" className="h-24 w-1/2 rounded-xl bg-teal-100 dark:bg-teal-950" />
                                </>
                            )}
                        </span>
                        <span className="mt-3 flex items-center justify-center gap-1 font-bold">
                            {prefs.mode === mode && <Check size={16} />}
                            {t(mode === "resume" ? "resume" : "focus")}
                        </span>
                    </button>
                ))}
            </div>
            <div className="mt-7 flex items-center justify-between" id="order">
                <h2 className="text-lg font-bold">{t("edit")}</h2>
                <button className="min-h-11 text-sm" disabled={!key} onClick={() => apply({ order: [...shortcuts] })}>
                    {t("resetHome")}
                </button>
            </div>
            <ol className="divide-y divide-slate-200 dark:divide-white/10" aria-live="polite">
                {visible.map((id, index) => (
                    <li className="flex items-center gap-2 py-2" key={id}>
                        <ServiceArt name={`tc-${artwork[id]}`} className="size-9 shrink-0" />
                        <span className="flex-1 text-sm font-semibold">{t(id)}</span>
                        {[-1, 1].map((step) => (
                            <button key={step} disabled={!key || !visible[index + step]}
                                className="tc-mini"
                                aria-label={`${t(id)} ${t(step === 1 ? "next" : "prev")}`}
                                onClick={() => apply({ order: swapShortcuts(prefs.order, id, visible[index + step]) })}>
                                {step === 1 ? <ArrowDown size={18} /> : <ArrowUp size={18} />}
                            </button>
                        ))}
                    </li>
                ))}
            </ol>
        </div>
    );
}
