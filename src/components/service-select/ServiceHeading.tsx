import type { ReactNode } from "react";

import { catScene } from "./mascots";
import { Mascot } from "./Mascot";
import styles from "./mascot.module.css";

// 시안에 정의된 서비스별 풍경만 바꾸고 캐릭터 선택과 재생은 공유한다.
const landscapes: Record<string, string> = {
    "tc-listening": "sky", "tm-sound": "sky", "tm-speak": "sky", "tm-pals": "sky", "t-market": "mint", "tm-user": "sky", "tm-paper": "pink", "tm-toon": "pink",
    "tm-post": "pink", "tc-money": "mint", "tm-cards": "mint", "t-night": "dusk",
};

interface ServiceHeadingProps {
    title: ReactNode;
    description?: ReactNode;
    art: string;
    children?: ReactNode;
}

/** 서비스 입구의 제목과 핵심 동작을 먼저 놓는다. 좁은 화면에서 장식은 축소한다. */
export function ServiceHeading({ title, description, art, children }: ServiceHeadingProps) {
    const scene = catScene(art);
    return (
        <header data-landscape={landscapes[art]} className={`${styles.paper} flex min-h-28 sm:min-h-[129px] flex-col justify-center gap-2 py-5 pl-4 pr-[31%] sm:pl-7`}>
            <h1 className="text-balance text-xl font-extrabold tracking-tight sm:text-[1.91rem]">
                {title}
            </h1>
            {description && (
                <div className="text-pretty text-sm font-semibold leading-relaxed sm:text-base text-[var(--tc-muted)]">
                    {description}
                </div>
            )}
            {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}

            {/* 등록된 장면은 재생을 유지하고 나머지는 기존 스프라이트로 표시한다. */}
            {scene ? (
                <Mascot scene={scene} interactive className={styles.corner} />
            ) : (
                <svg aria-hidden="true" className={styles.corner}>
                    <use href={`/images/service-art.svg#${art}`} width="100%" height="100%" />
                </svg>
            )}
        </header>
    );
}
