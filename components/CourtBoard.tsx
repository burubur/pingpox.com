"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { MessageKey } from "@/lib/i18n";
import {
  STATUSES,
  categoriesOf,
  fmtClock,
  setsWon,
  type Court,
  type CourtBoardData,
  type CourtMatch,
  type CourtStatus,
} from "@/lib/courts";
import { isRefereeScoreboardEnabled } from "@/lib/flags";
import { clearAllShared, overlayCourtScore } from "@/lib/score-sync";
import { useLiveCourtScores } from "@/lib/use-live-scores";
import { useI18n } from "./I18nProvider";

/** A table as the board shows it: the example snapshot plus the wall-clock ms its clock started (null: when the page opened). */
type Table = Court & { sinceMs: number | null };

type Notice = { kind: "assigned"; match: string; n: number } | { kind: "reset" };

const STATUS_KEY: Record<CourtStatus, MessageKey> = {
  live: "ct.status.live",
  warmup: "ct.status.warmup",
  free: "ct.status.free",
  unavailable: "ct.status.unavailable",
};

function initialTables(data: CourtBoardData): Table[] {
  return data.tables.map((t) => ({ ...t, sinceMs: null }));
}

/** Event-ops board: every table of the venue, a summary bar, filters and the next-match queue. */
export default function CourtBoard({ data }: { data: CourtBoardData }) {
  const { t } = useI18n();
  const [tables, setTables] = useState<Table[]>(() => initialTables(data));
  const [queue, setQueue] = useState<CourtMatch[]>(data.queue);
  const [done] = useState(data.matchesDone);
  const [status, setStatus] = useState<CourtStatus | "all">("all");
  const [category, setCategory] = useState("all");
  // Real timestamps, so a throttled timer or a background tab never makes the clocks fall behind.
  const [clock, setClock] = useState({ origin: 0, now: 0 });
  const [notice, setNotice] = useState<Notice | null>(null);
  const queueRef = useRef<HTMLElement>(null);
  /** Queue position of the item just assigned, so focus can land on the one that took its place. */
  const refocus = useRef<number | null>(null);
  const scoreboardOn = isRefereeScoreboardEnabled();
  const courtIds = useMemo(() => data.tables.map((t) => t.id), [data.tables]);
  const liveScores = useLiveCourtScores(courtIds, scoreboardOn);

  useEffect(() => {
    const start = Date.now();
    setClock({ origin: start, now: start });
    const timer = window.setInterval(() => setClock((c) => ({ ...c, now: Date.now() })), 1000);
    return () => window.clearInterval(timer);
  }, []);

  // After an assignment the focused button is gone: move focus to the item that took its place, or to the panel title.
  useEffect(() => {
    const at = refocus.current;
    if (at === null) return;
    refocus.current = null;
    const buttons = queueRef.current?.querySelectorAll<HTMLElement>(".ct-assign:not(:disabled)");
    const next = buttons && buttons.length > 0 ? buttons[Math.min(at, buttons.length - 1)] : null;
    (next ?? queueRef.current?.querySelector<HTMLElement>("#ct-queue-title"))?.focus();
  }, [queue, tables]);

  const categories = useMemo(() => categoriesOf(data), [data]);
  const firstFree = tables.find((x) => x.status === "free") ?? null;
  const displayTables = useMemo(
    () => (scoreboardOn ? tables.map((x) => overlayCourtScore(x, liveScores[x.id])) : tables),
    [tables, liveScores, scoreboardOn],
  );
  const counts = useMemo(() => {
    const c: Record<CourtStatus, number> = { live: 0, warmup: 0, free: 0, unavailable: 0 };
    for (const x of displayTables) c[x.status] += 1;
    return c;
  }, [displayTables]);

  const shown = displayTables.filter(
    (x) =>
      (status === "all" || x.status === status) &&
      (category === "all" || (x.match !== null && x.match.category === category)),
  );

  const assign = (match: CourtMatch) => {
    if (!firstFree) return;
    const target = firstFree.id;
    setTables((prev) =>
      prev.map((x) =>
        x.id === target
          ? { ...x, status: "warmup", match, history: [], points: null, umpire: null, elapsedSec: 0, reason: null, sinceMs: Date.now() }
          : x,
      ),
    );
    setQueue((prev) => prev.filter((q) => q.id !== match.id));
    if (scoreboardOn) clearAllShared([target]);
    refocus.current = Math.max(0, queue.findIndex((q) => q.id === match.id));
    setNotice({ kind: "assigned", match: `${match.a} vs ${match.b}`, n: target });
  };

  const noticeText = notice
    ? notice.kind === "assigned"
      ? t("ct.assigned", { match: notice.match, n: notice.n })
      : t("ct.resetDone")
    : "";

  const reset = () => {
    setTables(initialTables(data));
    setQueue(data.queue);
    setStatus("all");
    setCategory("all");
    const restart = Date.now();
    setClock({ origin: restart, now: restart });
    setNotice({ kind: "reset" });
    if (scoreboardOn) clearAllShared(courtIds);
  };

  return (
    <div className="hub" id="meja">
      <div className="hub-head">
        <div className="wrap hub-head-row">
          <div>
            <p className="lbl">{t("ct.kicker")}</p>
            <h1 className="page-title">{t("ct.title")}</h1>
          </div>
          <p className="hub-count">
            <span className="badge b-sample">{t("ct.sampleBadge")}</span>
            {" "}
            {data.event} · {data.venue}
          </p>
        </div>
      </div>

      <main className="wrap hub-main">
        <p className="banner" role="note">
          <span aria-hidden="true">ℹ️</span>
          <span>
            <b>{t("ct.sampleBold")}</b> {t("ct.sampleText")}
          </span>
        </p>

        <section className="ct-summary" aria-label={t("ct.summary")}>
          <div className="ct-stat is-live">
            <b>{counts.live + counts.warmup}</b>
            <span className="lbl">{t("ct.inUse")}</span>
            <small>{t("ct.inUseSub", { live: counts.live, warmup: counts.warmup })}</small>
          </div>
          <div className="ct-stat is-free">
            <b>{counts.free}</b>
            <span className="lbl">{t("ct.free")}</span>
            <small>{t("ct.freeSub", { n: counts.unavailable })}</small>
          </div>
          <div className="ct-stat is-done">
            <b>{done}</b>
            <span className="lbl">{t("ct.done")}</span>
            <small>{t("ct.doneSub")}</small>
          </div>
          <div className="ct-stat is-queue">
            <b>{queue.length}</b>
            <span className="lbl">{t("ct.queued")}</span>
            <small>{t("ct.queuedSub")}</small>
          </div>
        </section>

        <div className="filters ct-filters" role="group" aria-label={t("ct.filters")}>
          <div className="f">
            <label className="lbl" htmlFor="ct-status">{t("ct.filterStatus")}</label>
            <select id="ct-status" value={status} onChange={(e) => setStatus(e.target.value as CourtStatus | "all")}>
              <option value="all">{t("ct.filterAll")}</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>{t(STATUS_KEY[s])}</option>
              ))}
            </select>
          </div>
          <div className="f">
            <label className="lbl" htmlFor="ct-category">{t("ct.filterCategory")}</label>
            <select id="ct-category" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="all">{t("ct.filterAllCategories")}</option>
              {categories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div className="toggles">
            <button type="button" className="btn btn-light ct-reset" onClick={reset}>{t("ct.reset")}</button>
          </div>
        </div>

        <p className="sr" role="status" aria-live="polite">{noticeText}</p>
        {noticeText ? <p className="ct-notice" aria-hidden="true">{noticeText}</p> : null}

        <div className="ct-layout">
          <section aria-label={t("ct.tables")}>
            <p className="meta">
              <span className="count">{t("ct.shown", { n: shown.length, total: tables.length })}</span>
            </p>
            {shown.length === 0 ? (
              <div className="empty-state">
                <div className="big" aria-hidden="true">🏓</div>
                <h3>{t("ct.emptyTitle")}</h3>
                <p>{t("ct.emptyText")}</p>
              </div>
            ) : (
              <ul className="ct-grid">
                {shown.map((x) => (
                  <li key={x.id}>
                    <TableCard table={x} clock={clock} bestOf={data.bestOf} scoreboardOn={scoreboardOn} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          <aside className="ct-queue" aria-labelledby="ct-queue-title" ref={queueRef}>
            <h2 id="ct-queue-title" className="ct-queue-title" tabIndex={-1}>{t("ct.queueTitle")}</h2>
            <p className="ct-queue-note">
              {firstFree ? t("ct.queueNextFree", { n: firstFree.id }) : t("ct.queueNoFree")}
            </p>
            {queue.length === 0 ? (
              <p className="ct-queue-empty">{t("ct.queueEmpty")}</p>
            ) : (
              <ol className="ct-queue-list">
                {queue.map((q, i) => (
                  <li key={q.id} className="ct-qitem">
                    <span className="ct-qnum" aria-hidden="true">{i + 1}</span>
                    <div className="ct-qbody">
                      <p className="lbl ct-qcat">{q.category} · {q.round}</p>
                      <p className="ct-qplayers">{q.a} <span>vs</span> {q.b}</p>
                      <p className="ct-qto">
                        {firstFree ? t("ct.suggested", { n: firstFree.id }) : t("ct.waitTable")}
                      </p>
                    </div>
                    <button
                      type="button"
                      className="btn btn-hot ct-assign"
                      disabled={!firstFree}
                      onKeyDown={(e) => {
                        // A held Enter must not keep assigning as focus moves to the next button (Space fires on keyup, so it is left alone).
                        if (e.repeat && e.key === "Enter") e.preventDefault();
                      }}
                      onClick={() => assign(q)}
                    >
                      {t("ct.assign")}
                    </button>
                  </li>
                ))}
              </ol>
            )}
            <p className="ct-queue-foot">{t("ct.assignNote")}</p>
          </aside>
        </div>
      </main>
    </div>
  );
}

function TableCard({
  table,
  clock,
  bestOf,
  scoreboardOn,
}: {
  table: Table;
  clock: { origin: number; now: number };
  bestOf: number;
  scoreboardOn: boolean;
}) {
  const { t } = useI18n();
  const { status, match } = table;
  const label = t(STATUS_KEY[status]);
  const elapsed = (table.elapsedSec ?? 0) + (clock.now - (table.sinceMs ?? clock.origin)) / 1000;
  const [setA, setB] = setsWon(table.history);

  return (
    <article className={`ct-card is-${status}`} aria-label={`${t("ct.table", { n: table.id })}: ${label}`}>
      <div className="ct-card-top">
        <h3 className="ct-name">{t("ct.table", { n: table.id })}</h3>
        <span className={`ct-badge ct-b-${status}`}>
          {status === "live" ? <span className="ct-dot" aria-hidden="true" /> : null}
          {label}
        </span>
      </div>

      {match && (status === "live" || status === "warmup") ? (
        <>
          <p className="lbl ct-cat">{match.category} · {match.round}</p>
          <div className="ct-board">
            <div className="ct-row ct-row-head" aria-hidden="true">
              <span />
              <span className="lbl">{t("ct.sets")}</span>
              <span className="lbl">{t("ct.game")}</span>
            </div>
            {[match.a, match.b].map((name, i) => {
              const pts = table.points ? table.points[i] : null;
              const other = table.points ? table.points[1 - i] : null;
              const lead = pts !== null && other !== null && pts > other;
              return (
                <div className="ct-row" key={i}>
                  <span className="ct-player">{name}</span>
                  <span className="ct-sets">
                    <span className="sr">{t("ct.sets")}: </span>
                    {status === "live" || table.history.length > 0 ? (i === 0 ? setA : setB) : "–"}
                  </span>
                  <span className={`ct-pts${lead ? " is-lead" : ""}`}>
                    <span className="sr">{t("ct.game")}: </span>
                    {pts === null ? "–" : pts}
                  </span>
                </div>
              );
            })}
          </div>
          {status === "live" || table.history.length > 0 || table.points !== null ? (
            <p className="ct-hist">
              {table.history.length === 0
                ? t("ct.game1")
                : t("ct.history", { v: table.history.map(([a, b]) => `${a}–${b}`).join(", ") })}
              {" · "}
              {t("ct.bestOf", { n: bestOf })}
            </p>
          ) : (
            <p className="ct-hist">{t("ct.warmupNote")}</p>
          )}
          <dl className="ct-meta">
            <div>
              <dt className="lbl">{t("ct.umpire")}</dt>
              <dd className={table.umpire ? undefined : "ct-open"}>{table.umpire ?? t("ct.umpireOpen")}</dd>
            </div>
            <div>
              <dt className="lbl">{status === "live" ? t("ct.elapsed") : t("ct.warmupTime")}</dt>
              <dd className="ct-clock">{fmtClock(elapsed)}</dd>
            </div>
          </dl>
          {scoreboardOn && table.sinceMs === null ? (
            <Link className="btn btn-hot ct-score-link" href={`/meja/${table.id}/skor`}>
              {t("ct.openScore")}
            </Link>
          ) : null}
        </>
      ) : status === "free" ? (
        <div className="ct-idle">
          <p>{t("ct.freeText")}</p>
          <p className="ct-idle-sub">{t("ct.freeHint")}</p>
        </div>
      ) : (
        <div className="ct-idle is-off">
          <p>{table.reason === "light" ? t("ct.reasonLight") : t("ct.reasonNet")}</p>
          <p className="ct-idle-sub">{t("ct.offHint")}</p>
        </div>
      )}
    </article>
  );
}
