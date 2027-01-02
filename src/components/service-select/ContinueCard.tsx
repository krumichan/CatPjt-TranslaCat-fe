"use client";

import { Headphones } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { Link } from "@/navigation";
import { listeningService } from "@/services/language-learning/listeningService";
import { resumableListening } from "./homeModel";
import styles from "./home.module.css";

/** 확인된 활성 세션으로만 바로 이동한다. 계정이 바뀔 때 상위에서 이 카드를 다시 만든다. */
export function ContinueCard({ enabled }: { enabled: boolean }) {
    const t = useTranslations("Navigation");
    const [resume, setResume] = useState<ReturnType<typeof resumableListening>>(null);

    useEffect(() => {
        if (!enabled) return;
        let live = true;
        let timer: ReturnType<typeof setTimeout> | undefined;

        // 조회 실패나 만료 시 새 세션을 임의로 만들지 않고 학습 입구를 보여 준다.
        void listeningService.getActiveSession().then((result) => {
            if (!live) return;
            const active = resumableListening(result, Date.now());
            setResume(active);
            if (active) {
                timer = setTimeout(() => setResume(null), Math.min(active.expiry - Date.now(), 2147483647));
            }
        }).catch(() => undefined);

        return () => {
            live = false;
            clearTimeout(timer);
        };
    }, [enabled]);

    return (
        <Link href={resume?.href ?? "/language-learning/listening"} className={styles.feature}
            data-testid="home-continue">
            <span className={styles.caption}>
                {t("languageLearning")} · {t("listening")}
            </span>
            <strong>{t("listen")}</strong>
            {resume?.total != null && resume.total > 0 && (
                <progress className="b-progress" aria-label={t("resume")} value={resume.completed} max={resume.total} />
            )}
            <span className={styles.action}><Headphones aria-hidden size={16} />
                {resume?.left != null ? t("left", { count: resume.left }) : t(resume ? "resume" : "study")}
            </span>
            <span aria-hidden className={styles.station} />
        </Link>
    );
}
