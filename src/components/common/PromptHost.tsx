"use client";

import { useTranslations } from "next-intl";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Surface } from "./Surface";

type Question = {
    message: string;
    confirm: boolean;
    finish: (accepted: boolean) => void;
};

const eventName = "translacat:prompt";

/** 표시할 수 없는 확인 요청은 승인하지 않는다. 페이지를 떠날 때 대기 중인 확인도 취소한다. */
function request(message: string, confirm: boolean) {
    return new Promise<boolean>((finish) => {
        const detail = { message, confirm, finish };
        const event = new CustomEvent<Question>(eventName, { detail, cancelable: true });
        if (document.dispatchEvent(event)) finish(false);
    });
}

/** 명시적인 확인 버튼을 눌렀을 때만 true를 반환한다. */
export function ask(message: string) {
    return request(message, true);
}

/** 작업 실패 안내를 현재 열린 대화상자 위에 순서대로 표시한다. */
export function inform(message: string) {
    void request(message, false);
}

/** 여러 기능의 확인 요청을 라우트 단위로 분리하고 중복 클릭이 다음 작업에 전달되지 않게 한다. */
export function PromptHost() {
    const t = useTranslations("Navigation.panel");
    const path = usePathname();
    const [queue, setQueue] = useState<Question[]>([]);

    useEffect(() => {
        const pending = new Set<Question>();
        const receive = (event: Event) => {
            const { detail } = event as CustomEvent<Question>;
            event.preventDefault();
            const question = {
                ...detail,
                finish: (answer: boolean) => {
                    pending.delete(question);
                    detail.finish(answer);
                },
            };
            pending.add(question);
            setQueue((items) => [...items, question]);
        };
        document.addEventListener(eventName, receive);

        return () => {
            document.removeEventListener(eventName, receive);
            pending.forEach((question) => question.finish(false));
            setQueue([]);
        };
    }, [path]);

    const current = queue[0];
    if (!current) return null;

    // 닫기, 취소, Escape로는 변경 요청을 진행하지 않는다.
    const close = (answer: boolean) => {
        setQueue((items) => items.filter((item) => item !== current));
        current.finish(answer);
    };

    return (
        <Surface title={t("okay")} onDismiss={() => close(false)}>
            <p className="whitespace-pre-line">{current.message}</p>
            <footer className="tc-dialog-actions mt-5">
                {current.confirm && <button type="button" className="tc-btn" onClick={() => close(false)}>{t("abort")}</button>}
                <button type="button" className="tc-btn tc-fill" onClick={() => close(true)}>{t("okay")}</button>
            </footer>
        </Surface>
    );
}
