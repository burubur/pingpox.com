"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { Venue } from "@/lib/venues";
import { useI18n } from "./I18nProvider";

function sortId(values: Set<string>) {
  return Array.from(values).sort((a, b) => a.localeCompare(b, "id"));
}

function placeLine(venue: Venue, cityNa: string): string {
  return [venue.city ?? cityNa, venue.province].filter(Boolean).join(" · ");
}

export function VenueDirectory({ venues }: { venues: Venue[] }) {
  const { t } = useI18n();
  const [q, setQ] = useState("");
  const [city, setCity] = useState("");

  const cities = useMemo(
    () => sortId(new Set(venues.map((venue) => venue.city).filter((value): value is string => !!value))),
    [venues],
  );

  const query = q.trim().toLowerCase();
  const rows = venues.filter((venue) => {
    if (city && venue.city !== city) return false;
    if (!query) return true;
    const haystack = [venue.name, venue.city, venue.province, venue.address, venue.tournamentName, venue.notes]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return haystack.includes(query);
  });

  const filtered = query !== "" || city !== "";
  const noSource = venues.length === 0;
  const hasSample = venues.some((venue) => venue.sample);
  const hasPublic = venues.some((venue) => !venue.sample && venue.sources.length > 0);

  return (
    <div className="hub" id="lokasi">
      <div className="hub-head">
        <div className="wrap hub-head-row">
          <div>
            <p className="lbl">{t("venues.kicker")}</p>
            <h1 className="page-title">{t("venues.title")}</h1>
          </div>
          <p className="hub-count">{noSource ? t("common.noData") : t("venues.count", { n: rows.length })}</p>
        </div>
      </div>
      <div className="hub-tools">
        <div className="wrap hub-tools-row">
          <label className="search">
            <span className="sr">{t("venues.search")}</span>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-4-4" />
            </svg>
            <input
              type="search"
              placeholder={t("venues.searchPlaceholder")}
              autoComplete="off"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </label>
          <section className="filters venue-filters" aria-label={t("venues.filters")}>
            <div className="f">
              <label className="lbl" htmlFor="f-venue-city">
                {t("venues.city")}
              </label>
              <select id="f-venue-city" value={city} onChange={(e) => setCity(e.target.value)}>
                <option value="">{t("venues.cityAll")}</option>
                {cities.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </div>
          </section>
        </div>
      </div>
      <main className="wrap hub-main">
        <div className="intro">
          <p>{t("venues.intro")}</p>
        </div>
        {hasSample ? (
          <p className="banner" role="status">
            <span>
              <strong>{t("venues.sampleBold")}</strong>
              {t("venues.sampleText")}
            </span>
          </p>
        ) : null}
        {hasPublic ? (
          <p className="banner venue-public-note" role="note">
            <span>
              <strong>{t("venues.publicBold")}</strong>
              {t("venues.publicText")}
            </span>
          </p>
        ) : null}
        {rows.length === 0 ? (
          <div className="empty-state">
            <div className="big" aria-hidden="true">
              🏓
            </div>
            <h2>{noSource || !filtered ? t("venues.emptyTitle") : t("venues.noMatchTitle")}</h2>
            <p>{noSource ? t("venues.emptyText") : t("venues.noMatchText")}</p>
            {filtered ? (
              <p>
                <button
                  type="button"
                  className="btn btn-hot"
                  onClick={() => {
                    setQ("");
                    setCity("");
                  }}
                >
                  {t("venues.reset")}
                </button>
              </p>
            ) : null}
          </div>
        ) : (
          <ul className="venue-grid">
            {rows.map((venue) => (
              <li key={venue.id}>
                <article className="venue-card">
                  <div className="venue-card-top">
                    <p className="lbl">{venue.kind === "training" ? t("venues.kindTraining") : t("venues.kindTournament")}</p>
                    <div className="chipsrow">
                      {venue.sample ? <span className="badge b-sample">{t("common.sample")}</span> : null}
                      {!venue.sample && venue.sources.length > 0 ? (
                        <span className="badge b-conf">{t("venues.publicBadge")}</span>
                      ) : null}
                      {!venue.sample && venue.sources.length === 0 ? (
                        <span className="badge b-unconf">{t("venues.communityBadge")}</span>
                      ) : null}
                    </div>
                  </div>
                  <h2 className="venue-name">{venue.name}</h2>
                  <p className="venue-where">{placeLine(venue, t("venues.cityNa"))}</p>
                  <p className="venue-meta">{venue.address ?? t("venues.addressNa")}</p>
                  {venue.tournamentName && venue.tournamentHref ? (
                    <p className="venue-meta">
                      {t("venues.usedBy")}{" "}
                      <Link href={venue.tournamentHref}>{venue.tournamentName}</Link>
                    </p>
                  ) : null}
                  {venue.notes ? <p className="venue-meta">{venue.notes}</p> : null}
                  {venue.sources.length > 0 ? (
                    <p className="venue-sources">
                      {venue.sources.map((href, index) => (
                        <a key={href} href={href} rel="noopener noreferrer" target="_blank">
                          {venue.sources.length === 1 ? t("common.sourceOne") : t("common.sourceN", { n: index + 1 })}
                          <span className="sr">{t("common.newTab")}</span>
                        </a>
                      ))}
                    </p>
                  ) : null}
                  {venue.sourceNotes.length > 0 ? (
                    <p className="venue-meta">{venue.sourceNotes.join(" · ")}</p>
                  ) : null}
                  {venue.sources.length === 0 && venue.sourceNotes.length === 0 ? (
                    <p className="venue-meta">{t("common.sourceMissing")}</p>
                  ) : null}
                </article>
              </li>
            ))}
          </ul>
        )}
        <p className="hub-when venue-privacy">{t("venues.privacy")}</p>
      </main>
    </div>
  );
}
