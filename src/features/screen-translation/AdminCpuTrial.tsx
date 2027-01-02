import { useEffect, useRef, useState, type ReactNode } from "react";

import { apiClient } from "@/lib/apiClient";

import { sendCpuCommand } from "./serverTranslator";
import { button, muted, panel, primary } from "./styles";

const labels = {
    title: ["관리자 서버 번역 시험", "管理者サーバー翻訳テスト", "Admin server translation test"],
    guide: ["모델을 불러온 뒤 예문을 눌러 번역하세요. 예문만 전송하며 화면은 공유하지 않습니다.",
        "モデルを読み込み、例文を押して翻訳します。例文だけを送信し、画面は共有しません。",
        "Load a model and select a sample to translate. Only the sample is sent. Your screen stays private."],
    load: ["불러오기", "読み込む", "Load"],
    translate: ["예문 번역", "例文を翻訳", "Translate sample"],
    release: ["모델 해제", "モデルを解放", "Unload model"],
    back: ["기기 번역으로 돌아가기", "端末翻訳に戻る", "Return to device translation"],
    pending: ["처리 중…", "処理中…", "Working…"],
    ready: ["번역 준비 완료", "翻訳の準備ができました", "Ready to translate"],
    released: ["모델을 해제했습니다.", "モデルを解放しました。", "Model unloaded."],
    denied: ["관리자 로그인을 확인하세요.", "管理者としてログインしてください。", "Check your administrator sign-in."],
    failed: ["완료 여부를 확인하지 못했습니다. 자동으로 다시 요청하지 않습니다.",
        "完了を確認できませんでした。自動では再送しません。", "Result unconfirmed. No automatic retry."],
};

const names = { basic: "Hy-MT3 1.8B", game: "Anyder E2B" };
const samples = { ja: "駅の東口で会いましょう。", ko: "역 동쪽 출구에서 만나요." };
type Model = keyof typeof names;
type Ticket = { model: Model; generation: string };
type Result = { requestId: string; translatedText: string };
type Action = "load" | "translations" | "unload";
type Props = { login: string; locale: string; children: ReactNode };

/** 기존 관리자 설정에서 시험 링크를 직접 열었을 때만 수동 요청을 제공한다. */
export function AdminCpuTrial({ login, locale, children }: Props) {
    const [trial, setTrial] = useState<boolean | null>(null);
    const [ticket, setTicket] = useState<Ticket | null>(null);
    const [notice, setNotice] = useState<keyof typeof labels | null>(null);
    const [answer, setAnswer] = useState("");
    const task = useRef<AbortController | null>(null);
    const pending = notice === "pending";
    const index = locale === "ko" ? 0 : locale === "en" ? 2 : 1;

    // 링크는 화면만 선택한다. 세션 교체와 이탈 때 요청을 취소하고 추가 발신은 하지 않는다.
    useEffect(() => {
        setTrial(window.location.hash === "#cpu-trial");
        return () => task.current?.abort();
    }, []);

    // 현재 탭의 모델 세대만 사용한다. 실패한 해제는 확인 상태로 표시하지 않는다.
    async function run(action: Action, model: Model, sourceLanguage: keyof typeof samples = "ja") {
        if (!login || task.current || (action === "load" ? !!ticket : ticket?.model !== model)) return;
        const controller = new AbortController();
        task.current = controller;
        setNotice("pending");
        setAnswer("");

        try {
            // 누른 단추마다 POST 한 건만 허용하고 요청 ID와 응답의 소유를 확인한다.
            const timeout = action === "load" ? 95_000 : action === "translations" ? 135_000 : 8_000;
            const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(timeout)]);
            const requestId = crypto.randomUUID();
            const body = action === "load" ? { model } : action === "unload"
                ? { generation: ticket?.generation }
                : { generation: ticket?.generation, requestId, sourceLanguage, text: samples[sourceLanguage] };
            const result = await sendCpuCommand<Ticket | Result>(apiClient, action, body, login, signal);
            signal.throwIfAborted();

            if (action === "load") {
                if (!result || !("model" in result) || result.model !== model ||
                    typeof result.generation !== "string" || !result.generation) throw Error("serverFailed");
                setTicket(result);
                setNotice("ready");
            } else if (action === "translations") {
                if (!result || !("requestId" in result) || result.requestId !== requestId ||
                    typeof result.translatedText !== "string" || !result.translatedText.trim()) throw Error("serverFailed");
                setAnswer(result.translatedText);
                setNotice(null);
            } else {
                setTicket(null);
                setNotice("released");
            }
        } catch (error) {
            if (!controller.signal.aborted) {
                setNotice(error instanceof Error && error.message === "serverDenied" ? "denied" : "failed");
            }
        } finally {
            task.current = null;
        }
    }

    if (trial === null) return <div aria-busy="true" className="pt-24" />;
    if (!trial) return children;
    return (
        <div className="b-screen mx-auto max-w-3xl px-4 pt-24">
            <section className={panel + " space-y-4"} data-cpu-trial="" aria-busy={pending}>
                <h1 className="text-xl font-bold">{labels.title[index]}</h1>
                <p className={muted}>{labels.guide[index]}</p>
                <div className="flex flex-wrap gap-2">
                    {(["basic", "game"] as const).map(model => (
                        <button type="button" key={model} className={ticket?.model === model ? primary : button}
                            disabled={!!ticket || pending} data-load={model} onClick={() => run("load", model)}>
                            {names[model]} · {labels.load[index]}
                        </button>
                    ))}
                </div>
                {ticket && (["ja", "ko"] as const).map(language => (
                    <button type="button" key={language} className={button + " w-full flex-wrap"}
                        disabled={pending} data-sample={language}
                        onClick={() => run("translations", ticket.model, language)}>
                        <span lang={language}>{samples[language]}</span> · {labels.translate[index]}
                    </button>
                ))}
                <p role="status" className="break-words font-semibold">{notice ? labels[notice][index] : answer}</p>
                {ticket && <button type="button" data-release="" className={primary} disabled={pending}
                    onClick={() => run("unload", ticket.model)}>{labels.release[index]}</button>}
                {!ticket && !pending && <a className={button} href={`/${locale}/screen-translation`}>
                    {labels.back[index]}
                </a>}
            </section>
        </div>
    );
}
