"use client";

import { useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";

import { useHome } from "./useHome";
import type { CatScene, CatStyle } from "./mascots";
import styles from "./mascot.module.css";

interface MascotProps {
    scene: CatScene;
    className?: string;
    variant?: CatStyle;
    interactive?: boolean;
}

/** 링크 안에서는 정지 그림만 제공한다. 재생 버튼도 같은 상자와 원본 여백을 유지한다. */
export function Mascot({ scene, className, variant, interactive = false }: MascotProps) {
    const { prefs } = useHome();
    const t = useTranslations("Navigation");

    return (
        <MascotPlayer scene={scene} className={className} variant={variant ?? prefs.mascot}
            interactive={interactive} playLabel={t("playCat")} stopLabel={t("stopCat")} />
    );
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

    const poster = `url("${path}-still.webp")`;
    const image = playing && ready === path ? `url("${path}.webp")` : poster;
    const art = <span aria-hidden="true" className={styles.frame} style={{ backgroundImage: image }} />;

    if (!interactive) {
        return <span aria-hidden="true" className={`${styles.still} ${className ?? ""}`}>{art}</span>;
    }

    return (
        <button type="button" aria-label={playing ? stopLabel : playLabel}
            className={`${styles.trigger} ${className ?? ""}`}
            onClick={() => { setReady(""); setPlaying(!playing); }}>
            {art}
        </button>
    );
}
