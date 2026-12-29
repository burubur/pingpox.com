"use client";

import { CALENDAR_HREF, isChromeLive, LIST_HREF, upcomingChrome, type ChromeEvent } from "@/lib/chrome";
import { useToday } from "@/lib/use-today";
import { fmtRange, type DayKey } from "@/lib/tournament";
import type { Lang } from "@/lib/i18n";
import { useI18n } from "./I18nProvider";
import { Logo } from "./Logo";

export function SiteFooter({
  updated,
  events,
  buildDay,
}: {
  updated: Record<Lang, string | null>;
  events: ChromeEvent[];
  buildDay: DayKey;
}) {
  const today = useToday(buildDay);
  const { t, lang } = useI18n();
  const updatedText = updated[lang];
  const upcoming = upcomingChrome(events, today).slice(0, 4);
  return (
    <footer id="tentang">
      <div className="wrap">
        <div className="foot-grid">
          <div className="foot-brand">
            <a className="logo" href="/">
              <Logo />
            </a>
            <p>{t("foot.tagline")}</p>
          </div>
          <div className="foot-col">
            <h2>{t("foot.events")}</h2>
            <ul>
              <li>
                <a href={LIST_HREF}>{t("foot.list")}</a>
              </li>
              <li>
                <a href={CALENDAR_HREF}>{t("foot.calendar")}</a>
              </li>
            </ul>
            <h2>{t("foot.players")}</h2>
            <ul>
              <li>
                <a href="/pemain">{t("foot.directory")}</a>
              </li>
            </ul>
            <h2>{t("foot.rankings")}</h2>
            <ul>
              <li>
                <a href="/peringkat">{t("foot.playerRankings")}</a>
              </li>
            </ul>
            <h2>{t("foot.results")}</h2>
            <ul>
              <li>
                <a href="/hasil">{t("foot.matchResults")}</a>
              </li>
            </ul>
            <h2>{t("foot.registration")}</h2>
            <ul>
              <li>
                <a href="/pendaftaran">{t("foot.openRegistration")}</a>
              </li>
            </ul>
            <h2>{t("foot.live")}</h2>
            <ul>
              <li>
                <a href="/live">{t("foot.liveVideo")}</a>
              </li>
            </ul>
            <h2>{t("foot.eventOps")}</h2>
            <ul>
              <li>
                <a href="/meja">{t("foot.courtBoard")}</a>
              </li>
            </ul>
            <h2>{t("foot.courses")}</h2>
            <ul>
              <li>
                <a href="/kursus">{t("foot.packagesEval")}</a>
              </li>
            </ul>
            <h2>{t("foot.locations")}</h2>
            <ul>
              <li>
                <a href="/lokasi">{t("foot.venues")}</a>
              </li>
            </ul>
            <h2>{t("foot.about")}</h2>
            <ul>
              <li>
                <a href="/tentang">{t("foot.aboutSite")}</a>
              </li>
            </ul>
            <h2>{t("foot.news")}</h2>
            <ul>
              <li>
                <a href="/berita">{t("foot.list")}</a>
              </li>
            </ul>
          </div>
          <div className="foot-col">
            <h2>{t("foot.upcoming")}</h2>
            {upcoming.length === 0 ? (
              <p>{t("foot.noUpcoming")}</p>
            ) : (
              <ul>
                {upcoming.map((event) => (
                  <li key={event.href}>
                    <a href={event.href}>
                      {event.name}
                      <small>
                        {fmtRange(event.start, event.end, lang)}
                        {isChromeLive(event, today) ? t("foot.ongoing") : ""}
                      </small>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="foot-col">
            <h2>{t("foot.data")}</h2>
            <p>
              {t("foot.dataFrom")} <code>tournaments.json</code>
              {t("foot.dataSources")} {t("foot.dataNote")}
            </p>
            <p>{t("foot.updated", { date: updatedText ?? "—" })}</p>
          </div>
        </div>
      </div>
    </footer>
  );
}
