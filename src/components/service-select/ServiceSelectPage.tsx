"use client";

import { BookMarked, Camera, ListOrdered, Mic, Monitor, SlidersHorizontal } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { SCREEN_PATH } from "@/features/screen-translation/model";
import { Link } from "@/navigation";
import { artwork } from "./homeModel";
import { useHome } from "./useHome";
import { ContinueCard } from "./ContinueCard";
import { ServiceArt } from "./ServiceArt";
import { Mascot } from "./Mascot";
import catStyles from "./mascot.module.css";
import styles from "./home.module.css";

/** 사용자 순서와 공개 범위를 유지하면서 현재 계정이 열 수 있는 서비스만 표시한다. */
export function ServiceSelectPage() {
    const t = useTranslations("Navigation");
    const service = useTranslations("ServiceSelect");
    const locale = useLocale();
    const { key, items, order, prefs, displayName } = useHome();

    // 최근 메뉴는 저장된 키를 현재 권한으로 다시 확인한다. 경로나 본문을 저장하지 않는다.
    const recent = items.filter((item) => prefs.recent.includes(item.key) && item.key !== "home")
        .sort((a, b) => prefs.recent.indexOf(a.key) - prefs.recent.indexOf(b.key));
    const focus = prefs.mode === "translate";
    const featured = (["cameraTranslation", "voice"] as const)
        .flatMap((id) => items.filter((item) => item.key === id));
    // 영역 캡처는 별도 문서로 이동해야 브라우저 격리 정책이 적용된다.
    const resume = items.some((item) => item.key === "screenTranslation")
        ? "screenTranslation" : "cameraTranslation";
    const cards = focus ? featured : [resume, "wordbook"].flatMap((key) =>
        items.filter((item) => item.key === key),
    );
    const visible = order.filter((id) => !focus || !featured.some((item) => item.key === id));
    const primary = visible.flatMap((id) => items.filter((item) => item.key === id));
    const community = items.filter((item) => ["chat", "friendsTab", "boards", "support"].includes(item.key));

    return (
        <div className={styles.home} data-testid="service-home">
            <div className={`${styles.banner} ${catStyles.paper}`}>
                <h1>{displayName ? t("greeting", { name: displayName }) : t("welcomeHome")}</h1>
                <p>{t("invitation")}</p>
                <Mascot scene="home" interactive className={catStyles.corner} />
            </div>

            {/* 최근 항목이 없으면 빈 제목과 여백도 남기지 않는다. */}
            {recent.length > 0 && (
                <section data-testid="recent-services" aria-label={t("recentServices")} className={styles.recent}>
                    <h2>{t("recentServices")}</h2>
                    {recent.map(({ key: id, href }) => {
                        const isolated = href === SCREEN_PATH;
                        const Destination = isolated ? "a" : Link;

                        return (
                            <Destination key={id} href={isolated ? `/${locale}${href}` : href}>
                                <ServiceArt name={`tc-${artwork[id]}`} className="size-8 shrink-0" />
                                {t(id)}
                            </Destination>
                        );
                    })}
                </section>
            )}

            <div className={styles.row} data-testid="home-feature-heading">
                <h2>{focus ? t("focus") : t("resume")}</h2>
                <Link href="/settings/general"><SlidersHorizontal aria-hidden size={16} />{t("prefs")}</Link>
            </div>
            <div className={styles.features}>
                {!focus && <ContinueCard key={key} enabled={Boolean(key)} />}
                {cards.map(({ key: id, href }) => {
                    const isolated = href === SCREEN_PATH;
                    const Destination = isolated ? "a" : Link;
                    return (
                        <Destination
                            key={id}
                            href={isolated ? `/${locale}${href}` : href}
                            className={styles.feature}
                            data-testid={focus ? `service-card-${id}` : undefined}
                            data-service={id}
                        >
                            <span className={styles.caption}>{isolated ? t("hints.screenTranslation") : id === "wordbook" ? t("hints.wordbook") : t(id === "voice" ? "conversation" : "photos")}</span>
                            <strong>{t(id)}</strong>
                            <span className={styles.action}>
                                    {id === "wordbook" ? <BookMarked size={16} /> :
                                        isolated ? <Monitor size={16} /> : id === "voice" ? <Mic size={16} /> : <Camera size={16} />}
                                    {service("start")}
                                </span>
                            <ServiceArt name={`tc-${artwork[id]}`} className={styles.featureArt} />
                        </Destination>
                    );
                })}
            </div>

            <section>
                <div className={styles.row}>
                    <h2>{t("serviceLinks")}</h2>
                    <Link href="/settings/general#order"><ListOrdered size={16} />{t("edit")}</Link>
                </div>
                <div className={styles.tiles}>
                    {[...primary, ...community].map(({ key: id, href }) => {
                        // 화면 번역은 공유 메모리 격리 정책이 적용되는 새 문서로 연다.
                        const isolated = href === SCREEN_PATH;
                        const Destination = isolated ? "a" : Link;
                        const title = id === "platform" ? service("novelTitle") : t(id);

                        return (
                            <Destination
                                key={id}
                                href={isolated ? `/${locale}${href}` : href}
                                data-testid={`service-card-${id === "platform" ? "novel" : id}`}
                                data-service={id}
                                className="tc-service-accent tc-service-card"
                                aria-label={title}
                            >
                                <ServiceArt name={`tc-${artwork[id]}`} />
                                <span><strong>{title}</strong><small>{t(`hints.${id}`)}</small></span>
                            </Destination>
                        );
                    })}
                    <Link href="/guides" locale={locale === "learning" ? "ja" : locale}
                        data-testid="service-guide-link" data-service="guide" className="tc-service-accent tc-service-card">
                        <ServiceArt name="tm-guide" />
                        <span><strong>{service("guideLink")}</strong><small>{t("hints.guide")}</small></span>
                    </Link>
                    <Link href="/settings" data-service="settings" className="tc-service-accent tc-service-card">
                        <ServiceArt name="tm-user" />
                        <span><strong>{t("settings")}</strong><small>{t("prefs")}</small></span>
                    </Link>
                </div>
            </section>
        </div>
    );
}
