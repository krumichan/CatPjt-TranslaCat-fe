"use client";

import { useTheme } from "next-themes";
import { type CSSProperties, useEffect, useState } from "react";

import type { CatScene, CatStyle } from "./mascots";
import styles from "./mascot.module.css";

export interface MascotProps {
    scene: CatScene;
    className?: string;
    variant?: CatStyle;
    interactive?: boolean;
}

interface PlayerProps extends MascotProps {
    playLabel: string;
    stopLabel: string;
}

/** 공개 가이드에서도 로그인 조회나 앱 번역 공급자 없이 그림을 재생한다. */
export function MascotPlayer({ scene, className, variant, interactive, playLabel, stopLabel }: PlayerProps) {
    const { resolvedTheme } = useTheme();
    const [playing, setPlaying] = useState(false);
    const [ready, setReady] = useState("");
    const style = variant ?? "white";
    const palette = style === "ink" ? (resolvedTheme === "dark" ? "ink-dark" : "ink-light") : "white";
    const path = `/mascots/${palette}/${scene}`;

    // 화면을 벗어나면 타이머를 해제한다. 첫 클릭 전에는 정지 그림만 요청한다.
    useEffect(() => {
        if (!playing) return;
        const motion = new Image();
        let timer: number;
        motion.onload = () => {
            setReady(path);
            timer = window.setTimeout(() => setPlaying(false), 3600);
        };
        motion.onerror = () => setPlaying(false);
        motion.src = path + ".webp";

        return () => {
            motion.onload = null;
            motion.onerror = null;
            window.clearTimeout(timer);
        };
    }, [path, playing]);

    // 첫 렌더링에는 테마 조회보다 HTML의 dark 클래스 적용이 빠를 수 있다.
    // 투명 그림은 실제 배경과 같은 CSS 조건으로 선 색을 선택한다.
    const suffix = playing && ready === path ? ".webp" : "-still.webp";
    const image: CSSProperties & { "--ink-light"?: string; "--ink-dark"?: string } = style === "ink"
        ? {
            "--ink-light": `url("/mascots/ink-light/${scene}${suffix}")`,
            "--ink-dark": `url("/mascots/ink-dark/${scene}${suffix}")`,
        }
        : { backgroundImage: `url("${path}${suffix}")` };
    const art = <span aria-hidden="true" className={styles.frame} style={image} />;

    if (!interactive) {
        return <span aria-hidden="true" className={`${styles.still} ${className ?? ""}`}>{art}</span>;
    }

    return (
        <button type="button" aria-label={playing ? stopLabel : playLabel}
            className={`b-mascot-control ${styles.trigger} ${className ?? ""}`}
            onClick={() => { setReady(""); setPlaying(!playing); }}>
            {art}
        </button>
    );
}
