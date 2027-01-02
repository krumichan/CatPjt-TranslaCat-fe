import type { ReactNode } from "react";

import { catScene } from "./mascots";
import { Mascot } from "./Mascot";
import styles from "./mascot.module.css";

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
        <header className={`${styles.paper} flex min-h-28 flex-col justify-center gap-2 py-5 pl-4 pr-[31%] sm:pl-7`}>
            <h1 className="text-balance text-xl font-extrabold tracking-tight sm:text-[1.65rem]">
                {title}
            </h1>
            {description && (
                <div className="text-pretty text-sm leading-relaxed text-[var(--tc-muted)]">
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
