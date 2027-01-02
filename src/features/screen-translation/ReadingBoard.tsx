import type { Phrase, Zone } from "./engine";
import type { Text } from "./messages";
import type { Preferences } from "./model";
import { panel } from "./styles";

const order: Zone[] = ["focus", "center", "chat", "quest", "other"];

type Props = {
    phrases: Phrase[];
    answers: Map<string, string>;
    preferences: Preferences;
    text: Text;
};

/** 원문과 일치하는 토큰만 ruby로 표시한다. 번역 완료 전에도 읽을 수 있다. */
export function ReadingBoard({ phrases, answers, preferences, text }: Props) {
    return (
        <div className="grid items-start gap-4 xl:grid-cols-2" style={{ fontSize: preferences.fontSize }}>
            {order.map(zone => {
                const items = phrases.filter(item => item.zone === zone);
                if (!items.length) return null;

                return (
                    <details open key={zone} className={panel + (zone === "focus" || zone === "center" || items.length === phrases.length ? " xl:col-span-2" : "")}>
                        <summary className="cursor-pointer text-sm font-extrabold text-teal-700 dark:text-teal-300">
                            {text(zone)} <span className="ml-1 font-normal tabular-nums">{items.length}</span>
                        </summary>
                        <div className="mt-2 divide-y divide-slate-200 dark:divide-slate-700">
                            {items.map(({ text: line, ruby }) => (
                                <div key={line} className="py-3 [overflow-wrap:anywhere]">
                                    <p lang="ja" className="leading-[2.1]">
                                        {preferences.showRuby && ruby.map(([s]) => s).join("") === line
                                            ? ruby.map(([word, reading], i) => reading
                                                ? <ruby key={i}>{word}<rt className="text-[0.55em] text-teal-700 dark:text-teal-300">{reading}</rt></ruby>
                                                : word)
                                            : line}
                                    </p>
                                    {answers.has(line) && <p lang="ko" className="mt-1 text-[0.84em] font-semibold leading-relaxed text-blue-800 dark:text-amber-200">
                                        {answers.get(line)}
                                    </p>}
                                </div>
                            ))}
                        </div>
                    </details>
                );
            })}
        </div>
    );
}
