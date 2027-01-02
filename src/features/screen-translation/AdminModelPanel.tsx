import { Server } from "lucide-react";

import type { Message, Text } from "./messages";
import type { ServerSelection } from "./serverTranslator";
import { models } from "./storage";
import { button, muted, panel, primary } from "./styles";

type Props = {
    current: ServerSelection | null;
    scope: string;
    login: string;
    description: Message;
    blocked: boolean;
    change: (selection: ServerSelection | null) => void;
    text: Text;
};

/** 공유 중인 관리자에게만 실행 가능한 두 모델과 이번에 서버로 보낼 원문 범위를 안내한다. */
export function AdminModelPanel({ current, scope, login, description, blocked, change, text }: Props) {
    // 서버 선택과 전송 승인은 브라우저 저장 설정에 포함하지 않는다.
    function select(server: ServerSelection["server"], name: string) {
        if (blocked || !login || !window.confirm(name + "\n" + text(description) + "\n" + text("serverConfirm"))) return;
        change({ server, name, login, scope });
    }

    return (
        <section className={panel + " space-y-3"} aria-label={text("serverTitle")}>
            <h2 className="flex items-center gap-2 font-bold"><Server size={17} />{text("serverTitle")}</h2>
            <p className={muted}>{text(description)}</p>
            <div className="flex flex-wrap gap-2">
                {models.map(({ id, name }) => id !== "quality" && (
                    <button type="button" key={id} className={current?.server === id ? primary : button}
                        disabled={blocked || !login} aria-pressed={current?.server === id}
                        onClick={() => select(id, name)}>
                        {name} · CPU
                    </button>
                ))}
                {current && <button type="button" className={button} onClick={() => change(null)}>
                    {text("serverExit")}
                </button>}
            </div>
            <p className={muted}>{text("serverRules")}</p>
        </section>
    );
}
