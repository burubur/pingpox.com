"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { fmtClock, setsWon, type Court } from "@/lib/courts";
import {
  addPoint,
  matchWinner,
  removePoint,
  serverOf,
  type Outcome,
  type Side,
  type Snapshot,
} from "@/lib/scoring";
import { publishShared, readShared, sameScore, subscribeShared, type SharedScore } from "@/lib/score-sync";
import type { MessageKey, Vars } from "@/lib/i18n";
import { useI18n } from "./I18nProvider";

/** What the status line under the pads says (a finished match lists the winner's games first), kept as data so it follows the language toggle. */
type Last =
  | { kind: "hint" }
  | { kind: "plus" | "minus"; side: Side; points: [number, number] }
  | { kind: "game"; n: number; side: Side; score: [number, number] }
  | { kind: "match"; side: Side; sets: [number, number] }
  | { kind: "undo"; points: [number, number] }
  | { kind: "reset" };

/**
 * `opener` is who serves first in game 1. The example data does not say, so the referee picks it.
 * `rev` is the version of the stored score this state came from: the rev it loaded or adopted, or the rev it was
 * written as. Every change is saved immediately, checked against this rev.
 */
type State = { snap: Snapshot; history: Snapshot[]; last: Last; opener: Side; rev: number };

const SIDES: readonly Side[] = [0, 1];
const LETTER = ["A", "B"] as const;

function initialSnapshot(table: Court): Snapshot {
  const live = table.status === "live";
  return {
    done: live ? table.history.map(([a, b]): [number, number] => [a, b]) : [],
    points: live && table.points ? [table.points[0], table.points[1]] : [0, 0],
  };
}

function initialState(table: Court): State {
  return { snap: initialSnapshot(table), history: [], last: { kind: "hint" }, opener: 0, rev: 0 };
}

/**
 * Referee scoreboard for one table. The score is saved in this browser only (localStorage) and mirrored to the
 * read-only spectator view /meja/[court]/penonton in the same browser. Nothing is sent to a server or other devices.
 */
export default function CourtScoreboard({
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
  const { t } = useI18n();
  const match = table.match;
  const [state, setState] = useState<State>(() => initialState(table));
  const [origin, setOrigin] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  // False until the saved score (if any) has been restored. Controls stay disabled until then, so no change
  // can be made before the restore and then be overwritten by it.
  const [restored, setRestored] = useState(false);
  /** Bumps the score digits after a point, minus, undo, or reset. `n` retriggers the animation. */
  const [pulse, setPulse] = useState<{ sides: readonly Side[]; n: number } | null>(null);
  const bump = (sides: readonly Side[]) => setPulse({ sides, n: Date.now() });
  useEffect(() => {
    if (!pulse) return;
    const timer = window.setTimeout(() => setPulse(null), 700);
    return () => window.clearTimeout(timer);
  }, [pulse]);
  const adopt = (v: SharedScore) => {
    setState((prev) => {
      if (v.rev < prev.rev) return prev;
      if (sameScore(prev, v)) return prev.rev === v.rev ? prev : { ...prev, rev: v.rev };
      return { ...prev, snap: v.snap, opener: v.opener, history: [], last: { kind: "hint" }, rev: v.rev };
    });
  };

  useEffect(() => {
    const saved = readShared(table.id);
    if (saved) adopt(saved);
    setRestored(true);
    // Follow newer scores written by another referee tab for this table in this browser.
    return subscribeShared(
      table.id,
      (v) => adopt(v),
      () => {
        setState(initialState(table));
      },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table.id]);

  useEffect(() => {
    const start = Date.now();
    setOrigin(start);
    setNow(start);
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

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
          <p>{t("sb.noMatchText")}</p>
        </div>
      </main>
      </div>
    );
  }

  const { snap, history, last, opener } = state;
  const [setA, setB] = setsWon(snap.done);
  const winner = matchWinner(snap, bestOf);
  const server = winner === null ? serverOf(snap, opener) : null;
  const names = [match.a, match.b];
  const gameNo = snap.done.length + 1;
  const elapsed =
    table.status === "live" && origin !== null ? (table.elapsedSec ?? 0) + (now - origin) / 1000 : (table.elapsedSec ?? 0);

  /**
   * Saves `next` right away, against the rev of the state it was computed from, and returns the state to keep:
   * `next` with its new rev, or the newer stored score if another referee tab got there first.
   * Runs inside a state updater, so it sees the latest state even during fast taps.
   */
  const commit = (prev: State, next: State): State => {
    if (!match || (table.status !== "live" && table.status !== "warmup")) return next;
    const result = publishShared(table.id, { snap: next.snap, opener: next.opener }, prev.rev);
    if (result.status === "written") return { ...next, rev: result.value.rev };
    if (result.status === "unchanged") return { ...next, rev: Math.max(next.rev, result.stored.rev) };
    const v = result.stored;
    if (sameScore(next, v)) return { ...next, rev: v.rev };
    return { ...prev, snap: v.snap, opener: v.opener, history: [], last: { kind: "hint" }, rev: v.rev };
  };

  const apply = (side: Side, delta: 1 | -1) => {
    if (!restored) return;
    if (delta > 0) {
      const preview = addPoint(snap, side, bestOf);
      if (preview.outcome === "none") return;
      bump(preview.outcome === "game" || preview.outcome === "match" ? SIDES : [side]);
    } else {
      if (snap.points[side] <= 0) return;
      bump([side]);
    }
    setState((prev) => {
      if (!restored) return prev;
      if (delta > 0) {
        const { next, outcome } = addPoint(prev.snap, side, bestOf);
        if (outcome === "none") return prev;
        return commit(prev, {
          ...prev,
          snap: next,
          history: [...prev.history, prev.snap],
          last: describe(prev.snap, next, outcome, side),
        });
      }
      const next = removePoint(prev.snap, side);
      if (!next) return prev;
      return commit(prev, {
        ...prev,
        snap: next,
        history: [...prev.history, prev.snap],
        last: { kind: "minus", side, points: [next.points[0], next.points[1]] },
      });
    });
  };

  const undo = () => {
    if (!restored || history.length === 0) return;
    bump(SIDES);
    setState((prev) => {
      const back = prev.history[prev.history.length - 1];
      if (!restored || !back) return prev;
      return commit(prev, {
        ...prev,
        snap: back,
        history: prev.history.slice(0, -1),
        last: { kind: "undo", points: [back.points[0], back.points[1]] },
      });
    });
  };

  const reset = () => {
    if (!restored) return;
    bump(SIDES);
    setState((prev) => (restored ? commit(prev, { ...initialState(table), last: { kind: "reset" }, rev: prev.rev }) : prev));
  };
  const setOpener = (side: Side) =>
    setState((prev) => (restored && prev.opener !== side ? commit(prev, { ...prev, opener: side }) : prev));

  const name = (side: Side) => names[side];
  const status = statusText(last, name, t);

  return (
    <div className="sb-shell">
    <main className="sb" id="skor">
      <div className="sb-top">
        {backLink}
        <div className="sb-meta">
          <h1 className="sb-title">
            <span className="sb-live" aria-hidden="true" />
            {t("sb.title", { n: table.id })}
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
          {t("sb.winner", { name: name(winner), a: winner === 0 ? setA : setB, b: winner === 0 ? setB : setA })}
        </p>
      ) : null}

      <div className="sb-pads">
        {SIDES.map((side) => {
          const letter = LETTER[side];
          const pts = snap.points[side];
          return (
            <section key={side} className={`sb-pad is-${letter.toLowerCase()}`} aria-label={name(side)}>
              {server === side ? <span className="sb-serve">{t("sb.serve")}</span> : null}
              <div className="sb-who">
                <span className="sb-av" aria-hidden="true">{letter}</span>
                <span className="sb-name">{name(side)}</span>
              </div>
              <p
                key={pulse && pulse.sides.includes(side) ? `pts-${side}-${pulse.n}` : `pts-${side}`}
                className={`sb-pts${pulse && pulse.sides.includes(side) ? " is-bump" : ""}`}
                aria-label={t("sb.pointsOf", { name: name(side) })}
              >
                {pts}
              </p>
              <p className="sb-games">
                {side === 0 ? setA : setB} <span className="lbl">{t("sb.setsWord")}</span>
              </p>
              <button
                type="button"
                className="sb-plus"
                disabled={!restored || winner !== null}
                aria-label={t("sb.addAria", { name: name(side) })}
                onClick={() => apply(side, 1)}
              >
                <span className="sb-plus-ic" aria-hidden="true">+</span>
                <span className="sb-plus-bl" aria-hidden="true">{t("sb.plus", { side: letter })}</span>
              </button>
              <button
                type="button"
                className="sb-minus"
                disabled={!restored || pts <= 0}
                aria-label={t("sb.subAria", { name: name(side) })}
                onClick={() => apply(side, -1)}
              >
                <span aria-hidden="true">− {t("sb.minus", { side: letter })}</span>
              </button>
            </section>
          );
        })}
      </div>

      <div className="sb-undo">
        <span>{status}</span>
        <button type="button" disabled={!restored || history.length === 0} onClick={undo}>
          {t("sb.undo")}
        </button>
      </div>
      <p className="sr" role="status" aria-live="polite">{last.kind === "hint" ? "" : status}</p>

      <div className="sb-opener" role="group" aria-label={t("sb.opener")}>
        <span>{t("sb.opener")}</span>
        {SIDES.map((side) => (
          <button
            key={side}
            type="button"
            aria-pressed={opener === side}
            disabled={!restored}
            aria-label={t("sb.openerAria", { name: name(side) })}
            onClick={() => setOpener(side)}
          >
            {LETTER[side]}
          </button>
        ))}
      </div>

      <p className="sb-foot">
        <Link className="sb-view-link" href={`/meja/${table.id}/penonton`} target="_blank" rel="noopener">
          {t("sb.openSpectator")}
        </Link>
      </p>
      <p className="sb-foot">
        {t("sb.localNote")}{" "}
        <button type="button" className="sb-reset" disabled={!restored} onClick={reset}>
          {t("sb.reset")}
        </button>
      </p>
    </main>
    </div>
  );
}

function describe(prev: Snapshot, next: Snapshot, outcome: Outcome, side: Side): Last {
  if (outcome === "game" || outcome === "match") {
    const closed = next.done[next.done.length - 1];
    const sets = setsWon(next.done);
    return outcome === "match"
      ? { kind: "match", side, sets: side === 0 ? sets : [sets[1], sets[0]] }
      : { kind: "game", n: prev.done.length + 1, side, score: [closed[0], closed[1]] };
  }
  return { kind: "plus", side, points: [next.points[0], next.points[1]] };
}

function statusText(
  last: Last,
  name: (s: Side) => string,
  t: (key: MessageKey, vars?: Vars) => string,
): string {
  switch (last.kind) {
    case "hint":
      return t("sb.hint");
    case "plus":
      return t("sb.lastPlus", { name: name(last.side), a: last.points[0], b: last.points[1] });
    case "minus":
      return t("sb.lastMinus", { name: name(last.side), a: last.points[0], b: last.points[1] });
    case "game":
      return t("sb.lastGame", { n: last.n, name: name(last.side), a: last.score[0], b: last.score[1] });
    case "match":
      return t("sb.lastMatch", { name: name(last.side), a: last.sets[0], b: last.sets[1] });
    case "undo":
      return t("sb.lastUndo", { a: last.points[0], b: last.points[1] });
    case "reset":
      return t("sb.lastReset");
  }
}
