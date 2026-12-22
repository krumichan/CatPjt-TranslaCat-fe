"use client";

import { BookOpenText, ChevronRight, Headphones, SlidersHorizontal } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { listeningCopy } from "@/features/listening/messages";
import { Link } from "@/navigation";
import { artwork } from "./homeModel";
import { useHome } from "./useHome";
import { ContinueCard } from "./ContinueCard";
import { ServiceArt } from "./ServiceArt";
import styles from "./home.module.css";

/** 홈과 전체 메뉴에서 같은 서비스 목록을 사용하고, 휴대폰에서는 최근 활동을 바로가기 아래로 옮긴다. */
export function ServiceSelectPage() {
    const t = useTranslations("Navigation");
    const service = useTranslations("ServiceSelect");
    const locale = useLocale();
    const listening = listeningCopy(locale);
    const { key, items, order, prefs } = useHome();
    const focus = prefs.mode === "translate";
    const recent = items.filter((item) => prefs.recent.includes(item.key) && item.key !== "home")
        .sort((a, b) => prefs.recent.indexOf(a.key) - prefs.recent.indexOf(b.key));

    // 번역 중심 모드에서는 상단 두 동작을 아래 목록에 중복 배치하지 않는다.
    const featured = ["cameraTranslation", "voice"] as const;
    const visible = order.filter((id) => !focus || (id !== "cameraTranslation" && id !== "voice"));

    return (
        <div className={styles.home}>
            <div className={styles.heading}>
                <h1>{t("home")}</h1>
                <Link href="/settings/general">
                    <SlidersHorizontal size={16} />{t("prefs")}
                </Link>
            </div>
            <div className={styles.layout} data-empty={!recent.length}>
                {focus ? (
                    <div className={styles.focus}>
                        {featured.map((id, i) => (
                            <Link key={id} href={items.find((item) => item.key === id)!.href}
                                data-testid={`service-card-${id}`}>
                                <strong>{t(i ? "voice" : "photo")}</strong>
                                <ServiceArt name={i ? "focus-audio" : "focus-photo"} />
                                <span>{t(i ? "conversation" : "photos")} <ChevronRight size={16} /></span>
                            </Link>
                        ))}
                    </div>
                ) : <ContinueCard key={key} enabled={Boolean(key)} />}

                <section className={styles.quick}>
                    <div className={styles.row}>
                        <h2>{t("quick")}</h2>
                        <Link href="/settings/general#order">{t("edit")}</Link>
                    </div>
                    <div className={styles.tiles} data-focus={focus}>
                        {visible.map((id) => (
                            <Link key={id} href={items.find((item) => item.key === id)!.href}
                                data-testid={`service-card-${id === "platform" ? "novel" : id}`}
                                aria-label={id === "platform" ? service("novelTitle") : t(id)}>
                                <ServiceArt name={`tc-${artwork[id]}`} />
                                <span>{id === "platform" ? service("novelTitle") : t(id === "cameraTranslation" ? "photo" : id)}</span>
                            </Link>
                        ))}
                    </div>
                </section>

                {recent.length > 0 && (
                    <section className={styles.recent}>
                        <h2>{t("recentServices")}</h2>
                        {recent.map(({ key: id, href, icon: Icon }) => (
                            <Link key={id} href={href}>
                                <Icon size={19} /> {t(id)} <ChevronRight className="ml-auto" size={16} />
                            </Link>
                        ))}
                    </section>
                )}
            </div>

            <div className={styles.more}>
                {process.env.NEXT_PUBLIC_LISTENING_ENABLED !== "false" && (
                    <Link href="/listening" data-testid="service-card-listening"
                        data-service="languageLearning" className="tc-service-accent tc-service-card"
                        title={listening("description")}>
                        <Headphones size={17} />{listening("title")}
                    </Link>
                )}
                {items.filter(({ key }) => ["chat", "boards", "support"].includes(key))
                    .map(({ key, href, icon: Icon }) => (
                        <Link key={key} href={href} data-testid={`service-card-${key}`} data-service={key}
                            className="tc-service-accent tc-service-card">
                            <Icon size={17} />{t(key)}
                        </Link>
                    ))}
                <Link href="/guides" locale={locale === "learning" ? "ja" : locale} data-testid="service-guide-link">
                    <BookOpenText size={17} />{service("guideLink")}
                </Link>
            </div>
        </div>
    );
}
