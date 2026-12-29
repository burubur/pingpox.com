"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { fmtClock, setsWon, type Court } from "@/lib/courts";
import { matchWinner, serverOf, type Side, type Snapshot } from "@/lib/scoring";
import { readShared, subscribeShared, type SharedScore } from "@/lib/score-sync";
import { useI18n } from "./I18nProvider";

const SIDES: readonly Side[] = [0, 1];
const LETTER = ["A", "B"] as const;

function initialShared(table: Court): SharedScore {
  const live = table.status === "live";
  const snap: Snapshot = {
    done: live ? table.history.map(([a, b]): [number, number] => [a, b]) : [],
    points: live && table.points ? [table.points[0], table.points[1]] : [0, 0],
  };
  return { snap, opener: 0, rev: 0 };
}

/**
 * Read-only spectator view for one table. It mirrors the referee scoreboard of the same table
 * in the same browser (localStorage + BroadcastChannel). No buttons change the score.
 */
export default function CourtSpectator({
  table,
  bestOf,
  event,
  venue,
}: {
  table: Court;
  bestOf: number;
  event: string;
  venue: string;
}) {
  const { t, lang } = useI18n();
  const match = table.match;
  const [shared, setShared] = useState<SharedScore>(() => initialShared(table));
  const seenRev = useRef(-1);
  const [fromReferee, setFromReferee] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [origin, setOrigin] = useState<number | null>(null);
  const [now, setNow] = useState(0);

  useEffect(() => {
    const start = Date.now();
    setOrigin(start);
    setNow(start);
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const saved = readShared(table.id);
    if (saved) {
      seenRev.current = saved.rev;
      setShared(saved);
      setFromReferee(true);
    }
    return subscribeShared(
      table.id,
      (v) => {
        if (v.rev < seenRev.current) return;
        seenRev.current = v.rev;
        setShared(v);
        setFromReferee(true);
        setUpdatedAt(Date.now());
      },
      () => {
        seenRev.current = -1;
        setShared(initialShared(table));
        setFromReferee(false);
        setUpdatedAt(null);
      },
    );
  }, [table]);

  const backLink = (
    <Link className="sb-back" href="/meja">
      {t("sb.back")}
    </Link>
  );

  if (!match || (table.status !== "live" && table.status !== "warmup")) {
    return (
      <div className="sb-shell">
      <main className="sb">
        <div className="sb-top">{backLink}</div>
        <div className="empty-state">
          <div className="big" aria-hidden="true">🏓</div>
          <h1 className="sb-empty-title">{t("sb.noMatchTitle", { n: table.id })}</h1>
          <p>{t("sp.noMatchText")}</p>
        </div>
      </main>
      </div>
    );
  }

  const { snap, opener } = shared;
  const [setA, setB] = setsWon(snap.done);
  const winner = matchWinner(snap, bestOf);
  const server = winner === null ? serverOf(snap, opener) : null;
  const names = [match.a, match.b];
  const gameNo = snap.done.length + 1;
  const elapsed =
    table.status === "live" && origin !== null ? (table.elapsedSec ?? 0) + (now - origin) / 1000 : (table.elapsedSec ?? 0);
  const updatedLabel =
    updatedAt === null
      ? null
      : new Date(updatedAt).toLocaleTimeString(lang === "en" ? "en-GB" : "id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" });

  return (
    <div className="sb-shell">
    <main className="sb sp" id="penonton">
      <div className="sb-top">
        {backLink}
        <div className="sb-meta">
          <h1 className="sb-title">
            <span className="sb-live" aria-hidden="true" />
            {t("sp.title", { n: table.id })}
          </h1>
          <p>
            {match.category} · {match.round}
            {" · "}
            {table.status === "live" ? <span className="sb-clock">⏱ {fmtClock(elapsed)}</span> : t("ct.status.warmup")}
          </p>
        </div>
      </div>

      <p className="sb-sample">
        <span className="badge b-sample">{t("ct.sampleBadge")}</span>
        <span className="badge sp-ro">{t("sp.readOnly")}</span>
        <span>
          {event} · {venue}
        </span>
      </p>

      <div className="sb-ctx">
        <svg viewBox="0 0 300 180" className="sb-table" aria-hidden="true" focusable="false">
          <rect x="20" y="30" width="260" height="120" rx="4" fill="#1f5fa8" stroke="#ffffff" strokeWidth="3" />
          <line x1="150" y1="22" x2="150" y2="158" stroke="#111827" strokeWidth="3" strokeDasharray="4 3" />
          <line x1="20" y1="90" x2="280" y2="90" stroke="#ffffff" strokeWidth="2" />
          <circle cx="12" cy="90" r="12" fill="#f97316" stroke="#ffffff" strokeWidth="3" />
          <circle cx="288" cy="90" r="12" fill="#dc2626" stroke="#ffffff" strokeWidth="3" />
        </svg>
        <ul className="sb-sets" aria-label={t("ct.sets")}>
          {snap.done.map(([a, b], i) => (
            <li key={i} className="sb-set">
              S{i + 1} {a}–{b}
            </li>
          ))}
          {winner === null ? (
            <li className="sb-set is-cur" aria-current="true">
              S{gameNo} {snap.points[0]}–{snap.points[1]}
            </li>
          ) : null}
        </ul>
      </div>

      <p className="sb-setline">
        <span className="lbl">{winner === null ? t("sb.setNo", { n: gameNo }) : t("sb.matchDone")}</span>
        <b>
          {setA} – {setB}
        </b>
        <span className="lbl">{t("sb.setsWord")}</span>
      </p>

      {winner !== null ? (
        <p className="sb-final" role="note">
          {t("sb.winner", { name: names[winner], a: winner === 0 ? setA : setB, b: winner === 0 ? setB : setA })}
        </p>
      ) : null}

      <div className="sb-pads" role="status" aria-live="polite">
        {SIDES.map((side) => {
          const letter = LETTER[side];
          return (
            <section key={side} className={`sb-pad sp-pad is-${letter.toLowerCase()}`} aria-label={names[side]}>
              {server === side ? <span className="sb-serve">{t("sb.serve")}</span> : null}
              <div className="sb-who">
                <span className="sb-av" aria-hidden="true">{letter}</span>
                <span className="sb-name">{names[side]}</span>
              </div>
              <p className="sb-pts sp-pts" aria-label={t("sb.pointsOf", { name: names[side] })}>{snap.points[side]}</p>
              <p className="sp-games">
                {side === 0 ? setA : setB} <span className="lbl">{t("sb.setsWord")}</span>
              </p>
            </section>
          );
        })}
      </div>

      <p className="sp-source">
        {fromReferee ? t("sp.following") : t("sp.waiting")}
        {updatedLabel ? ` · ${t("sp.updated", { time: updatedLabel })}` : ""}
      </p>

      <p className="sb-foot">
        <Link className="sb-view-link" href={`/meja/${table.id}/skor`}>
          {t("sp.openReferee")}
        </Link>
      </p>
      <p className="sb-foot">{t("sp.localNote")}</p>
    </main>
    </div>
  );
}
