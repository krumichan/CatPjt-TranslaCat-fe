"use client";

import { Choice } from "@/components/common/Choice";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import type { VoiceLanguage } from "@/types/voice";

interface VoiceMeetingLanguagesProps {
    languages: VoiceLanguage[];
    target: VoiceLanguage;
    selected: VoiceLanguage[];
    disabled: boolean;
    onChange: (languages: VoiceLanguage[]) => void;
}

/** 自動検出のまま会議言語を選択する。空の配列で無効にし、基本の訳先と逆方向の訳先を先頭から順に返す。 */
export function VoiceMeetingLanguages({
    languages,
    target,
    selected,
    disabled,
    onChange,
}: VoiceMeetingLanguagesProps) {
    const t = useTranslations("Voice");
    const enabled = selected.length > 0;
    const partners = selected.slice(1);
    const reverse = partners[0];
    const mainLabel = t(`language.${target}`);

    // 逆方向の訳先を変更しても、他の参加言語とその順序は保持する。
    function selectReverse(language: VoiceLanguage) {
        onChange([target, language, ...partners.filter((item) => item !== language)]);
    }

    return (
        <div className="mt-4 text-sm">
            <label className="inline-flex cursor-pointer items-center gap-2 py-1 font-medium">
                <input
                    type="checkbox"
                    checked={enabled}
                    disabled={disabled}
                    onChange={(event) => onChange(event.target.checked ? [target] : [])}
                    className="b-toggle" role="switch"
                />
                {t("meeting.enable")}
            </label>

            {enabled && (
                <fieldset
                    disabled={disabled}
                    aria-describedby="voice-meeting-directions"
                    className="mt-2 min-w-0 rounded-xl border border-zinc-200 px-3 pb-3 dark:border-zinc-700"
                >
                    <legend className="px-1 text-xs font-semibold text-zinc-600 dark:text-zinc-300">
                        {t("meeting.languages", { count: selected.length, max: languages.length })}
                    </legend>
                    <div className="mt-2 flex flex-wrap gap-2">
                        {languages.map((language) => {
                            const checked = selected.includes(language);
                            const primary = language === target;
                            return (
                                <label
                                    key={language}
                                    className={cn(
                                        "inline-flex min-h-10 items-center gap-2 rounded-lg border px-3",
                                        checked
                                            ? "border-blue-400 bg-blue-50 text-blue-800 dark:bg-blue-950 dark:text-blue-100"
                                            : "border-zinc-300 dark:border-zinc-700",
                                        !disabled && !primary && "cursor-pointer",
                                    )}
                                >
                                    <input
                                        type="checkbox"
                                        checked={checked}
                                        disabled={primary}
                                        className="size-4 accent-blue-600"
                                        onChange={(event) => onChange(event.target.checked
                                            ? [...selected, language]
                                            : selected.filter((item) => item !== language))}
                                    />
                                    {t(`language.${language}`)}
                                    {primary && <span className="text-xs">{t("meeting.primary")}</span>}
                                </label>
                            );
                        })}
                    </div>

                    {/* 3言語以上では選択順だけに頼らず、基本言語で話したときの訳先を変更できる。 */}
                    {partners.length > 1 && (
                        <label className="mt-3 flex flex-wrap items-center gap-2">
                            {t("meeting.reverseTarget", { language: mainLabel })}
                            <Choice
                                value={reverse}
                                onChange={(event) => selectReverse(event.target.value as VoiceLanguage)}
                                className="rounded-lg border border-zinc-300 bg-transparent px-2 py-1.5 dark:border-zinc-700"
                            >
                                {partners.map((language) => (
                                    <option key={language} value={language}>{t(`language.${language}`)}</option>
                                ))}
                            </Choice>
                        </label>
                    )}
                    <p
                        id="voice-meeting-directions"
                        role="status"
                        className="mt-2 text-sm font-medium text-blue-800 dark:text-blue-200"
                    >
                        {reverse ? (
                            <>
                                {mainLabel} ↔ {t(`language.${reverse}`)}
                                {partners.length > 1 && (
                                    <> · {partners.slice(1).map((code) => t(`language.${code}`)).join(", ")} → {mainLabel}</>
                                )}
                            </>
                        ) : t("meeting.choosePartner")}
                    </p>
                </fieldset>
            )}
        </div>
    );
}
