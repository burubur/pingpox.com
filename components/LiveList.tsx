"use client";

import Link from "next/link";
import { useMemo } from "react";
import { eventHref, fmtRange, isLive, isPast, placeLine, type DayKey, type Tournament } from "@/lib/tournament";
import { useToday } from "@/lib/use-today";
import { LIST_HREF } from "@/lib/chrome";
import { useI18n } from "./I18nProvider";
import YouTubeEmbed from "./YouTubeEmbed";

/** Tournaments with a YouTube live stream set that are under way or still ahead, live ones first. */
export default function LiveList({ tournaments, buildDay }: { tournaments: Tournament[]; buildDay: DayKey }) {
  const today = useToday(buildDay);
  const { t: tr, lang } = useI18n();

  const rows = useMemo(
    () =>
      tournaments
        .filter((t) => t.liveIds.length > 0 && !isPast(t, today))
        .sort((a, b) => Number(isLive(b, today)) - Number(isLive(a, today)) || (a.start ?? "9999").localeCompare(b.start ?? "9999")),
    [tournaments, today],
  );

  return (
    <div className="hub" id="live">
      <div className="hub-head">
        <div className="wrap hub-head-row">
          <div>
            <p className="lbl">{tr("live.kicker")}</p>
            <h1 className="page-title">{tr("live.title")}</h1>
          </div>
          <p className="hub-count">{tr("live.count", { n: rows.length })}</p>
        </div>
      </div>
      <main className="wrap hub-main">
        <p className="hub-when">{tr("live.note")}</p>
        {rows.length === 0 ? (
          <div className="empty-state">
            <div className="big" aria-hidden="true">📺</div>
            <h3>{tr("live.emptyTitle")}</h3>
            <p>{tr("live.emptyText")}</p>
            <Link className="btn btn-hot" href={LIST_HREF}>{tr("live.allEvents")}</Link>
          </div>
        ) : (
          <ul className="live-list">
            {rows.map((t) => (
              <li key={t.id}>
                <article className="live-card">
                  <p className="lbl reg-when">
                    {isLive(t, today) ? <span className="live-now">● {tr("live.now")}</span> : tr("live.soon")}
                    {" · "}
                    {fmtRange(t.start, t.end, lang)}
                  </p>
                  <h2 className="reg-name"><Link href={eventHref(t)}>{t.name}</Link></h2>
                  <p className="reg-place">{placeLine(t) || tr("na.location")}</p>
                  <YouTubeEmbed id={t.liveIds[0]} name={t.name} />
                  <div className="actions">
                    <Link className="reg-more" href={`${eventHref(t)}#live`}>{tr("live.details")}</Link>
                  </div>
                </article>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
