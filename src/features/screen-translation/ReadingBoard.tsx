import { phraseKey, type Phrase, type Translation, type Zone } from "./engine";
import type { Text } from "./messages";
import { translationTarget, type Preferences, type TargetLanguage } from "./model";
import { JapaneseText } from "./JapaneseText";
import { panel } from "./styles";

const order: Zone[] = ["focus", "center", "chat", "quest", "other"];

type Props = {
    phrases: Phrase[];
    answers: Map<string, Translation>;
    areaAnswers?: Map<string, Translation>;
    target: TargetLanguage;
    preferences: Preferences;
    text: Text;
};

/** 원문과 일치하는 토큰만 ruby로 표시한다. 번역 완료 전에도 읽을 수 있다. */
export function ReadingBoard({ phrases, answers, areaAnswers, target, preferences, text }: Props) {
    return (
        <div className="grid items-start gap-4 xl:grid-cols-2" style={{ fontSize: preferences.fontSize }}>
            {order.map(zone => {
                const items = phrases.filter(item => item.zone === zone);
                if (!items.length) return null;
                const ai = zone === "focus" && areaAnswers;
                const results = ai || answers;

                return (
                    <details open key={zone} className={panel + (zone === "focus" || zone === "center" || items.length === phrases.length ? " xl:col-span-2" : "")}>
                        <summary className="cursor-pointer text-sm font-extrabold text-teal-700 dark:text-teal-300">
                            {text(zone)}{ai && " · AI"} <span className="ml-1 font-normal tabular-nums">{items.length}</span>
                        </summary>
                        <div className="mt-2 divide-y divide-slate-200 dark:divide-slate-700">
                            {items.map(item => {
                                const key = phraseKey(item);
                                const destination = translationTarget(item.language, target);
                                const translated = destination && results.get(key);
                                return (
                                    <div key={key} className="py-3 [overflow-wrap:anywhere]">
                                        <div className="mb-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                                            {text(item.language)}
                                            {translated && destination && " → " + text(destination)}
                                        </div>
                                        <p lang={item.language} className="leading-[2.1]">
                                            {item.language === "ja"
                                                ? <JapaneseText value={item} enabled={preferences.showRuby} />
                                                : item.text}
                                        </p>
                                        {translated && destination && (
                                            <p lang={destination} className="mt-1 text-[0.84em] font-semibold leading-[2] text-blue-800 dark:text-amber-200">
                                                {destination === "ja"
                                                    ? <JapaneseText value={translated} enabled={preferences.showRuby} />
                                                    : translated.text}
                                            </p>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </details>
                );
            })}
        </div>
    );
}
