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
    if (scene) {
        return (
            <header className={`${styles.paper} relative flex min-h-32 flex-col justify-center gap-2 rounded-3xl py-5 pl-5 pr-[31%] sm:min-h-40 sm:pl-7`}>
                <h1 className="text-balance text-xl font-extrabold tracking-tight text-slate-900 sm:text-3xl dark:text-white">{title}</h1>
                {description && <div className="text-pretty text-sm leading-relaxed text-slate-600 dark:text-slate-200">{description}</div>}
                {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
                <Mascot scene={scene} interactive className={styles.corner} />
            </header>
        );
    }

    return (
        <header className="relative isolate flex [&:lang(ko)]:break-keep min-h-28 flex-col justify-center gap-2 overflow-hidden rounded-3xl bg-gradient-to-br from-blue-50 via-indigo-50 to-sky-100 px-5 py-5 sm:min-h-36 sm:px-7 dark:from-[#172f4d] dark:via-[#1a3552] dark:to-[#244967]">
            <svg aria-hidden="true" className="absolute right-1 -z-10 h-full w-[29%] max-w-50 sm:right-5">
                <use href={`/images/service-art.svg#${art}`} width="100%" height="100%" />
            </svg>
            <h1 className="max-w-[70%] text-balance text-xl font-extrabold tracking-tight text-slate-900 sm:text-3xl dark:text-white">{title}</h1>
            {description && <div className="max-w-[70%] text-pretty text-sm leading-relaxed text-slate-600 dark:text-slate-200">{description}</div>}
            {children && <div className="flex max-w-[70%] flex-wrap items-center gap-2">{children}</div>}
        </header>
    );
}
