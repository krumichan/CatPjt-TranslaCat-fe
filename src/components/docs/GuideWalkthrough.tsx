"use client";

import Image from "next/image";
import { useRef, useState, useSyncExternalStore } from "react";
import { ChevronLeft, ChevronRight, Monitor, RotateCcw, Smartphone, X, ZoomIn } from "lucide-react";

import type { GuideLocale } from "@/lib/docs/i18n";
import styles from "./GuideWalkthrough.module.css";

type Device = "pc" | "mobile";
type Frame = {
    src: string;
    width: number;
    height: number;
    box: number[];
};
type Step = {
    id: string;
    action: string;
    mobileAction?: string;
    pc?: Frame;
    mobile?: Frame;
};
export type GuideTour = {
    title: string;
    steps: Step[];
    result: string;
    note?: string;
};

const labels = {
    ko: {
        title: "사진으로 따라 하기", pc: "PC", mobile: "모바일", device: "화면 선택",
        previous: "이전", next: "다음 단계", restart: "처음부터", zoom: "크게 보기", close: "닫기",
        task: "작업 선택", select: "단계 선택", done: "완료 확인", failed: "사진을 불러오지 못했어요. 아래 설명을 따라 진행해 주세요.",
        hint: "빨간 점선을 눌러 다음 화면을 보세요. 예시를 눌러도 계정에는 반영되지 않아요.",
    },
    ja: {
        title: "画像で手順を確認", pc: "PC", mobile: "スマホ", device: "表示端末",
        previous: "前へ", next: "次の手順", restart: "最初から", zoom: "拡大", close: "閉じる",
        task: "操作を選択", select: "手順を選択", done: "完了の確認", failed: "画像を読み込めません。説明に沿って進めてください。",
        hint: "赤い点線の部分を押すと次の画面に進みます。アカウントには反映されません。",
    },
    en: {
        title: "Photo walkthrough", pc: "PC", mobile: "Mobile", device: "Device",
        previous: "Back", next: "Next step", restart: "Restart", zoom: "Enlarge", close: "Close",
        task: "Choose a task", select: "Choose a step", done: "Check your result", failed: "Image unavailable. Follow the instructions below.",
        hint: "Press the red outline to advance. Actions in this example never change your account.",
    },
} as const;

const phoneQuery = "(max-width: 767px)";

// 자동 선택은 브라우저 크기에 맞춘다. 직접 고른 기기는 창 크기와 관계없이 유지한다.
function watchViewport(update: () => void) {
    const media = window.matchMedia(phoneQuery);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
}

const readPhone = () => window.matchMedia(phoneQuery).matches;
const serverPhone = () => false;

/** 같은 동작을 우선 유지한다. 한쪽에만 있는 단계는 다음 공통 동작으로 이어 준다. */
function matchStep(steps: Step[], device: Device, id: string) {
    const start = Math.max(0, steps.findIndex((step) => step.id === id));
    const visible = steps.filter((step) => step[device]);
    const next = steps.slice(start).find((step) => step[device]);
    return { visible, index: next ? visible.indexOf(next) : visible.length - 1 };
}

// 원본 이미지와 클릭 위치가 확대 창과 본문에서 항상 같은 비율을 갖도록 계산한다.
function marker({ box: [x, y, w, h], width, height }: Frame) {
    const left = Math.max(4, x - 4);
    const top = Math.max(4, y - 4);
    return {
        left: left / width * 100 + "%",
        top: top / height * 100 + "%",
        width: (Math.min(width - 4, x + w + 4) - left) / width * 100 + "%",
        height: (Math.min(height - 4, y + h + 4) - top) / height * 100 + "%",
    };
}

/** 현재 작업의 한 장만 표시한다. 화면을 눌러도 서비스 API나 실제 계정에는 접근하지 않는다. */
export function GuideWalkthrough({ locale, tours }: { locale: GuideLocale; tours: GuideTour[] }) {
    const text = labels[locale === "ko" || locale === "ja" ? locale : "en"];
    const phone = useSyncExternalStore(watchViewport, readPhone, serverPhone);
    const [choice, setChoice] = useState<Device>();
    const [task, setTask] = useState(0);
    const [active, setActive] = useState("");
    const [broken, setBroken] = useState("");
    const viewer = useRef<HTMLDialogElement>(null);
    const panel = useRef<HTMLElement>(null);

    // 단계마다 화면 크기가 달라도 기기 전환 시 현재 위치와 목표를 유지한다.
    const device = choice ?? (phone ? "mobile" : "pc");
    const tour = tours[task];
    const { visible, index } = matchStep(tour.steps, device, active);
    const step = visible[index];
    const action = device === "mobile" && step.mobileAction ? step.mobileAction : step.action;
    const frame = step[device]!;
    const last = index === visible.length - 1;
    const advance = last ? text.restart : text.next;
    const feedback = last ? tour.result : undefined;

    // 모바일에서 이전 사진 아래에 스크롤이 남으면 새 설명부터 다시 읽도록 한다.
    function move(position: number, target = task) {
        viewer.current?.close();
        setTask(target);
        setActive(target === task ? visible[position]?.id ?? "" : "");

        // 페이지 제목은 유지하되 새 단계가 화면 밖에서 시작하는 경우에만 이동한다.
        const node = panel.current;
        if (node && node.getBoundingClientRect().top < 0) {
            node.scrollIntoView({ block: "start", behavior: "instant" });
        }
    }

    // 전체 해상도로 펼치고 첫 화면 밖의 버튼도 중앙에서 찾을 수 있게 한다.
    function enlarge() {
        const dialog = viewer.current;
        dialog?.showModal();
        dialog?.querySelector("button[data-hotspot]")?.scrollIntoView({ block: "center", inline: "center" });
    }

    // 원본과 강조 표시를 한 프레임에 담는다. 이미지 로드 실패 시에도 글과 이동 버튼은 남겨 둔다.
    function picture() {
        return (
            <div className={styles.frame} style={{ aspectRatio: frame.width + "/" + frame.height, maxWidth: frame.width }}>
                <Image
                    key={frame.src} src={frame.src} alt={action}
                    fill unoptimized onError={() => setBroken(frame.src)}
                />
                <button
                    type="button" data-hotspot="" className={styles.marker} style={marker(frame)}
                    aria-label={action + " · " + advance}
                    onClick={() => move(index + 1)}
                >
                    <span
                        style={{
                            left: frame.box[0] < frame.width * 0.07 ? "min(100%, 16px)" : 0,
                            top: frame.box[1] < frame.height * 0.09 ? "100%" : 0,
                        }}
                    >{index + 1}</span>
                </button>
            </div>
        );
    }

    return (
        <section ref={panel} aria-label={text.title} className={"not-prose " + styles.tour} data-walkthrough={device}>
            <div className={styles.header}>
                <strong>{text.title}</strong>
                <div role="group" aria-label={text.device} className={styles.switch}>
                    {(["pc", "mobile"] as const).map((value) => {
                        const Icon = value === "pc" ? Monitor : Smartphone;
                        return (
                            <button
                                type="button" key={value} aria-pressed={device === value}
                                onClick={() => setChoice(value)}
                            >
                                <Icon size={16} aria-hidden />{text[value]}
                            </button>
                        );
                    })}
                </div>
            </div>
            {tours.length > 1 ? (
                <select aria-label={text.task} value={task} onChange={(event) => move(0, Number(event.target.value))}>
                    {tours.map((item, i) => <option key={item.title} value={i}>{item.title}</option>)}
                </select>
            ) : <div className={styles.title}>{tour.title}</div>}
            <p className={styles.hint}>{text.hint}</p>
            {tour.note && <p className={styles.note}>{tour.note}</p>}
            <div className={styles.progress}>
                <div className={styles.line}><span style={{ width: (index + 1) / visible.length * 100 + "%" }} /></div>
                <span>{index + 1} / {visible.length}</span>
            </div>
            <div className={styles.step} aria-live="polite" aria-atomic>
                <span>{index + 1}</span><div>{action}</div>
            </div>
            <div className={styles.stage}>
                {broken === frame.src ? <p role="status">{text.failed}</p> : picture()}
            </div>
            {feedback && <p className={styles.result}><strong>{text.done}</strong> {feedback}</p>}
            <div className={styles.controls}>
                <button type="button" disabled={index === 0} onClick={() => move(index - 1)} aria-label={text.previous}>
                    <ChevronLeft size={18} aria-hidden /><span>{text.previous}</span>
                </button>
                <select aria-label={text.select} value={index} onChange={(event) => move(Number(event.target.value))}>
                    {visible.map((item, i) => (
                        <option value={i} key={item.id}>
                            {i === index ? (i + 1) + " / " + visible.length : (i + 1) + ". " + (device === "mobile" && item.mobileAction ? item.mobileAction : item.action)}
                        </option>
                    ))}
                </select>
                <button type="button" onClick={enlarge} disabled={broken === frame.src} aria-label={text.zoom}>
                    <ZoomIn size={18} aria-hidden /><span>{text.zoom}</span>
                </button>
                <button type="button" className={styles.next} onClick={() => move(index + 1)}>
                    {advance}{last ? <RotateCcw size={16} aria-hidden /> : <ChevronRight size={16} aria-hidden />}
                </button>
            </div>
            <dialog className={styles.dialog} ref={viewer} aria-label={text.zoom}>
                <div className={styles.toolbar}>
                    <span>{index + 1}. {action}</span>
                    <button type="button" onClick={() => viewer.current?.close()} aria-label={text.close}>
                        <X size={20} aria-hidden />
                    </button>
                </div>
                <div className={styles.scroll}>
                    <div style={{ width: frame.width }}>{picture()}</div>
                </div>
            </dialog>
        </section>
    );
}
