"use client";

import { useTranslations } from "next-intl";

import { useHome } from "./useHome";
import { MascotPlayer, type MascotProps } from "./MascotPlayer";

/** 링크 안에서는 정지 그림만 제공한다. 재생 버튼도 같은 상자와 원본 여백을 유지한다. */
export function Mascot({ scene, className, variant, interactive = false }: MascotProps) {
    const { prefs } = useHome();
    const t = useTranslations("Navigation");

    return (
        <MascotPlayer scene={scene} className={className} variant={variant ?? prefs.mascot}
            interactive={interactive && prefs.motion !== false} playLabel={t("playCat")} stopLabel={t("stopCat")} />
    );
}
