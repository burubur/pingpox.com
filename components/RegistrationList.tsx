"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { isRegistrationOpen, registrationState } from "@/lib/registration";
import { eventHref, fmtRange, placeLine, type DayKey, type Tournament } from "@/lib/tournament";
import { useToday } from "@/lib/use-today";
import { Deadline, RegistrationAction, Val } from "./EventParts";
import { LIST_HREF } from "@/lib/chrome";
import { useI18n } from "./I18nProvider";

/** Tournaments with registration currently open, soonest deadline first, with a province filter. */
export default function RegistrationList({ tournaments, buildDay }: { tournaments: Tournament[]; buildDay: DayKey }) {
  const today = useToday(buildDay);
  const { t: tr, lang } = useI18n();
  const [province, setProvince] = useState("");
  const [onlyConf, setOnlyConf] = useState(false);

  const open = useMemo(
    () =>
      tournaments
        .filter((t) => isRegistrationOpen(t, today))
        .sort((a, b) => (a.deadline ?? "").localeCompare(b.deadline ?? "") || (a.start ?? "9999").localeCompare(b.start ?? "9999")),
    [tournaments, today],
  );
  const tba = useMemo(() => tournaments.filter((t) => registrationState(t, today) === "tba").length, [tournaments, today]);
  const provinces = useMemo(
    () => Array.from(new Set(open.map((t) => t.province).filter(Boolean))).sort((a, b) => a.localeCompare(b, "id")),
    [open],
  );
  const rows = open.filter((t) => (!province || t.province === province) && (!onlyConf || !t.unconfirmed));

  return (
    <div className="hub" id="pendaftaran">
      <div className="hub-head">
        <div className="wrap hub-head-row">
          <div>
            <p className="lbl">{tr("reg.kicker")}</p>
            <h1 className="page-title">{tr("reg.title")}</h1>
          </div>
          <p className="hub-count">{tr("reg.count", { n: open.length })}</p>
        </div>
      </div>
      {open.length > 0 && (
        <div className="hub-tools">
          <div className="wrap hub-tools-row">
            <section className="filters" aria-label={tr("browser.filters")}>
              <div className="f">
                <label className="lbl" htmlFor="reg-prov">{tr("browser.province")}</label>
                <select id="reg-prov" value={province} onChange={(e) => setProvince(e.target.value)}>
                  <option value="">{tr("players.provinceAll")}</option>
                  {provinces.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
              </div>
              <div className="toggles">
                <label className="toggle">
                  <input type="checkbox" checked={onlyConf} onChange={(e) => setOnlyConf(e.target.checked)} />{" "}
                  {tr("browser.onlyConf")}
                </label>
              </div>
            </section>
          </div>
        </div>
      )}
      <main className="wrap hub-main">
        <p className="hub-when">{tr("reg.note")}</p>
        {open.length === 0 ? (
          <div className="empty-state">
            <div className="big" aria-hidden="true">📝</div>
            <h3>{tr("reg.emptyTitle")}</h3>
            <p>{tr("reg.emptyText")}</p>
            <Link className="btn btn-hot" href={LIST_HREF}>{tr("reg.allEvents")}</Link>
          </div>
        ) : rows.length === 0 ? (
          <div className="empty-state">
            <div className="big" aria-hidden="true">🔍</div>
            <h3>{tr("browser.noMatchTitle")}</h3>
            <p>{tr("browser.noMatchText")}</p>
          </div>
        ) : (
          <ul className="reg-list">
            {rows.map((t) => (
              <li key={t.id}>
                <article className="reg-card">
                  <p className="lbl reg-when">
                    {fmtRange(t.start, t.end, lang)}
                    {t.unconfirmed ? <span className="reg-unconf"> · ⚠ {tr("common.unconfirmed")}</span> : null}
                  </p>
                  <h2 className="reg-name"><Link href={eventHref(t)}>{t.name}</Link></h2>
                  <p className="reg-place">{placeLine(t) || tr("na.location")}</p>
                  <dl className="reg-facts">
                    <div><dt>{tr("detail.deadline")}</dt><dd><Deadline t={t} today={today} /></dd></div>
                    <div><dt>{tr("detail.fee")}</dt><dd><Val v={t.fee} /></dd></div>
                  </dl>
                  {t.categories.length > 0 ? (
                    <ul className="reg-divs" aria-label={tr("card.divisions")}>
                      {t.categories.map((c) => <li key={c}>{c}</li>)}
                    </ul>
                  ) : (
                    <p className="na">{tr("na.category")}</p>
                  )}
                  <div className="actions">
                    <RegistrationAction t={t} />
                    <Link className="reg-more" href={eventHref(t)}>{tr("reg.details")}</Link>
                  </div>
                </article>
              </li>
            ))}
          </ul>
        )}
        {tba > 0 && (
          <p className="found">
            {tr("reg.tbaNote", { n: tba })} <Link href={LIST_HREF}>{tr("reg.allEvents")}</Link>
          </p>
        )}
      </main>
    </div>
  );
}
