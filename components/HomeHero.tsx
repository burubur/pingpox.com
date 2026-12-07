"use client";

import { CALENDAR_HREF, featuredEvent, LIST_HREF, type ChromeEvent } from "@/lib/chrome";
import { useToday } from "@/lib/use-today";
import { fmtRange, type DayKey } from "@/lib/tournament";
import { useI18n } from "./I18nProvider";

type Feature = { event: ChromeEvent; kind: "next" | "live" };

export function HomeHero({ events, buildDay, total }: { events: ChromeEvent[]; buildDay: DayKey; total: number }) {
  const today = useToday(buildDay);
  const feature = featuredEvent(events, today);
  const { t } = useI18n();
  return (
    <section className="home-hero" aria-label={t("hero.aria")}>
      <div className="home-hero-bg">
        <div className="home-hero-glow" aria-hidden="true" />
        <div className="wrap home-hero-grid">
          <div>
            <p className="lbl">PingpoX</p>
            <h1>{t("hero.title")}</h1>
            <p className="lead">{t("hero.lead")}</p>
            <p className="hero-count">
              {total === 0 ? t("hero.countNone") : t("hero.count", { n: total })}
            </p>
            <div className="actions">
              <a className="btn btn-light" href={LIST_HREF}>
                {t("hero.viewSchedule")}
              </a>
              <a className="btn btn-ghost" href={CALENDAR_HREF}>
                {t("hero.viewCalendar")}
              </a>
            </div>
          </div>
          {feature && <FeatureCard feature={feature} />}
        </div>
      </div>
    </section>
  );
}

function FeatureCard({ feature }: { feature: Feature }) {
  const { event, kind } = feature;
  const { t, lang } = useI18n();
  return (
    <a className={`hero-card g${event.tone}`} href={event.href}>
      <span className="lbl">{kind === "live" ? t("common.live") : t("common.next")}</span>
      <strong>{event.name}</strong>
      <span>{fmtRange(event.start, event.end, lang)}</span>
      <span>{event.place || t("na.location")}</span>
      {event.unconfirmed ? (
        <span className="badge b-unconf">{t("common.unconfirmed")}</span>
      ) : (
        <span className="badge b-conf">{t("common.confirmed")}</span>
      )}
      <span className="mega-go">{t("hero.eventInfo")}</span>
    </a>
  );
}
