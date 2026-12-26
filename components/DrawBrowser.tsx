"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { MessageKey } from "@/lib/i18n";
import {
  divisionsFor,
  type BracketMatch,
  type DrawCatalog,
  type DrawTournamentOption,
  type MainDraw,
  type QualificationDraw,
} from "@/lib/draws";
import { eventHref, fmtUpdated } from "@/lib/tournament";
import { useI18n } from "./I18nProvider";

type Section = "kualifikasi" | "utama";

type Selection = {
  tournamentId: string;
  division: string;
  section: Section;
};

const EMPTY: Selection = { tournamentId: "", division: "", section: "kualifikasi" };
const PARAMS = new Set(["turnamen", "divisi", "bagian"]);

function readSelection(p: URLSearchParams): Selection {
  const section = p.get("bagian") === "utama" ? "utama" : "kualifikasi";
  return {
    tournamentId: p.get("turnamen") ?? "",
    division: p.get("divisi") ?? "",
    section,
  };
}

function writeSelection(sel: Selection, current: URLSearchParams = new URLSearchParams()): string {
  const p = new URLSearchParams();
  current.forEach((value, key) => {
    if (!PARAMS.has(key)) p.append(key, value);
  });
  if (sel.tournamentId) p.set("turnamen", sel.tournamentId);
  if (sel.division) p.set("divisi", sel.division);
  if (sel.section === "utama") p.set("bagian", "utama");
  const s = p.toString();
  return s ? `?${s}` : "";
}

type Props = {
  tournaments: DrawTournamentOption[];
  catalog: DrawCatalog;
};

export function DrawBrowserStatic(props: Props) {
  return <DrawBrowser {...props} initial={EMPTY} />;
}

export function DrawBrowserWithParams(props: Props) {
  const params = useSearchParams();
  return <DrawBrowser {...props} initial={readSelection(new URLSearchParams(params.toString()))} />;
}

function DrawBrowser({ tournaments, catalog, initial }: Props & { initial: Selection }) {
  const { t, lang } = useI18n();
  const [sel, setSel] = useState<Selection>(initial);

  const tournament = tournaments.find((row) => row.id === sel.tournamentId) ?? null;
  const divisions = tournament ? divisionsFor(tournament, catalog.draws) : [];
  const division = divisions.includes(sel.division) ? sel.division : divisions[0] ?? "";
  const draw =
    tournament && division
      ? catalog.draws.find((row) => row.tournamentId === tournament.id && row.division === division) ?? null
      : null;

  useEffect(() => {
    const nextSel = { ...sel, division };
    const next = `${window.location.pathname}${writeSelection(nextSel, new URLSearchParams(window.location.search))}`;
    const current = `${window.location.pathname}${window.location.search}`;
    if (next !== current) window.history.replaceState(window.history.state, "", next);
  }, [sel, division]);

  const publishedCount = catalog.draws.length;
  const sample = !!(draw?.sample || tournament?.sample);

  const pickTournament = (id: string) => {
    const next = tournaments.find((row) => row.id === id);
    const nextDivisions = next ? divisionsFor(next, catalog.draws) : [];
    setSel({ tournamentId: id, division: nextDivisions[0] ?? "", section: sel.section });
  };

  return (
    <div className="hub dr" id="undian">
      <div className="hub-head">
        <div className="wrap hub-head-row">
          <div>
            <p className="lbl">{t("draw.kicker")}</p>
            <h1 className="page-title">{t("draw.title")}</h1>
          </div>
          <p className="hub-count">
            {publishedCount === 0 ? t("common.noData") : t("draw.count", { n: publishedCount })}
          </p>
        </div>
      </div>

      <div className="hub-tools">
        <div className="wrap hub-tools-row dr-tools">
          <section className="filters dr-filters" aria-label={t("draw.filters")}>
            <div className="f">
              <label className="lbl" htmlFor="draw-tournament">
                {t("draw.tournament")}
              </label>
              <select
                id="draw-tournament"
                value={tournament?.id ?? ""}
                onChange={(e) => pickTournament(e.target.value)}
              >
                <option value="">{t("draw.pickTournament")}</option>
                {tournaments.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.sample ? `${row.name} · ${t("common.sample")}` : row.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="f">
              <label className="lbl" htmlFor="draw-division">
                {t("draw.division")}
              </label>
              <select
                id="draw-division"
                value={division}
                disabled={!tournament || divisions.length === 0}
                onChange={(e) => setSel((prev) => ({ ...prev, division: e.target.value }))}
              >
                {!tournament ? <option value="">{t("draw.pickDivisionFirst")}</option> : null}
                {tournament && divisions.length === 0 ? <option value="">{t("draw.noDivisions")}</option> : null}
                {divisions.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
          </section>
        </div>
      </div>

      <main className="wrap hub-main dr-main">
        <p className="hub-when">{t("draw.lead")}</p>

        {sel.tournamentId && !tournament ? (
          <EmptyDraw title={t("draw.unknownTitle")} text={t("draw.unknownText")} />
        ) : !tournament ? (
          <EmptyDraw title={t("draw.chooseTitle")} text={t("draw.chooseText")} />
        ) : divisions.length === 0 ? (
          <EmptyDraw title={t("draw.noDivisionTitle")} text={t("draw.noDivisionText")} />
        ) : !draw ? (
          <EmptyDraw
            title={t("draw.emptyTitle")}
            text={t("draw.emptyText", { tournament: tournament.name, division })}
            href={tournament.listed ? eventHref(tournament) : undefined}
            hrefLabel={t("draw.eventLink")}
          />
        ) : (
          <>
            {sample ? (
              <p className="dr-sample">
                <span className="badge b-sample">{t("common.sample")}</span> {t("draw.sampleNote")}
              </p>
            ) : null}
            <div className="dr-meta">
              <div>
                <p className="lbl">{t("draw.tournament")}</p>
                <h2>{tournament.name}</h2>
                <p>
                  {t("draw.division")}: <strong>{division}</strong>
                </p>
              </div>
              {tournament.listed ? (
                <Link className="dr-event" href={eventHref(tournament)}>
                  {t("draw.eventLink")} <span aria-hidden="true">›</span>
                </Link>
              ) : null}
            </div>

            <div className="dr-tabs" role="tablist" aria-label={t("draw.sections")}>
              <SectionTab
                id="kualifikasi"
                selected={sel.section === "kualifikasi"}
                label={t("draw.qualTab")}
                onSelect={() => setSel((prev) => ({ ...prev, division, section: "kualifikasi" }))}
              />
              <SectionTab
                id="utama"
                selected={sel.section === "utama"}
                label={t("draw.mainTab")}
                onSelect={() => setSel((prev) => ({ ...prev, division, section: "utama" }))}
              />
            </div>

            {sel.section === "kualifikasi" ? (
              <section className="dr-panel" id="panel-kualifikasi" role="tabpanel" aria-labelledby="tab-kualifikasi">
                <h2 className="dr-h">{t("draw.qualTitle")}</h2>
                <p className="dr-lead">{t("draw.qualLead")}</p>
                {draw.qualification ? (
                  <QualificationView draw={draw.qualification} />
                ) : (
                  <EmptyDraw title={t("draw.qualEmptyTitle")} text={t("draw.qualEmptyText")} />
                )}
              </section>
            ) : (
              <section className="dr-panel" id="panel-utama" role="tabpanel" aria-labelledby="tab-utama">
                <h2 className="dr-h">{t("draw.mainTitle")}</h2>
                <p className="dr-lead">{t("draw.mainLead")}</p>
                {draw.main ? <MainDrawView draw={draw.main} /> : <EmptyDraw title={t("draw.mainEmptyTitle")} text={t("draw.mainEmptyText")} />}
              </section>
            )}
          </>
        )}

        <p className="hub-where">
          {catalog.source ? t("common.source", { source: catalog.source }) : t("common.sourceMissing")}
          {catalog.updatedAt ? t("common.updated", { date: fmtUpdated(catalog.updatedAt, lang) ?? catalog.updatedAt }) : null}
        </p>
      </main>
    </div>
  );
}

function SectionTab({
  id,
  selected,
  label,
  onSelect,
}: {
  id: Section;
  selected: boolean;
  label: string;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="tab"
      id={`tab-${id}`}
      aria-selected={selected}
      aria-controls={`panel-${id}`}
      className={selected ? "on" : undefined}
      onClick={onSelect}
    >
      {label}
    </button>
  );
}

function EmptyDraw({
  title,
  text,
  href,
  hrefLabel,
}: {
  title: string;
  text: string;
  href?: string;
  hrefLabel?: string;
}) {
  return (
    <div className="empty-state">
      <div className="big" aria-hidden="true">
        🏓
      </div>
      <h3>{title}</h3>
      <p>{text}</p>
      {href && hrefLabel ? (
        <p>
          <Link className="btn btn-hot" href={href}>
            {hrefLabel}
          </Link>
        </p>
      ) : null}
    </div>
  );
}

function QualificationView({ draw }: { draw: QualificationDraw }) {
  const { t } = useI18n();
  return (
    <div className="dr-pools">
      {draw.pools.map((pool) => {
        const advance = Math.min(draw.advance, Math.max(0, pool.players.length - 1));
        return (
          <article key={pool.name} className="dr-pool">
            <header className="dr-pool-head">
              <h3>{t("draw.pool", { name: pool.name })}</h3>
              <span>{t("draw.topAdvance", { n: advance })}</span>
            </header>
            <ol className="dr-plist">
              {pool.players.map((player, i) => (
                <li key={`${pool.name}-${player.name}`} className={player.advanced ? "is-adv" : undefined}>
                  <span className="dr-no">{i + 1}</span>
                  <div>
                    <strong>
                      {player.name} {player.seed ? <SeedBadge seed={player.seed} /> : null}
                    </strong>
                    {player.club ? <p>{player.club}</p> : null}
                  </div>
                  {player.advanced ? (
                    <span className="dr-adv" title={t("draw.advances")}>
                      ✓
                    </span>
                  ) : null}
                </li>
              ))}
            </ol>
            <h4>{t("draw.pairings")}</h4>
            <ul className="dr-matches">
              {pool.matches.map((match, i) => (
                <li key={`${pool.name}-${i}`}>
                  <span className="dr-round">{t("draw.round", { n: match.round })}</span>
                  <span className="dr-vs">
                    <span>{match.a}</span>
                    <em>vs</em>
                    <span>{match.b}</span>
                  </span>
                  <span className="dr-when">
                    {match.score ? <strong>{match.score}</strong> : <span>{t("draw.unplayed")}</span>}
                    {match.time ? <span>{match.time}</span> : null}
                    {match.table ? <span>{t("draw.table", { n: match.table })}</span> : null}
                  </span>
                </li>
              ))}
            </ul>
          </article>
        );
      })}
    </div>
  );
}

function MainDrawView({ draw }: { draw: MainDraw }) {
  const { t } = useI18n();
  return (
    <div className="dr-bracket-wrap">
      <div className="dr-bracket">
        {draw.rounds.map((round, index) => {
          const label = round.name ?? roundLabel(draw.rounds, index, t);
          return (
            <section key={index} className="dr-bround" aria-label={label}>
              <h3>{label}</h3>
              <ol>
                {round.matches.map((match, matchIndex) => (
                  <li key={matchIndex}>
                    <BracketCard match={match} />
                  </li>
                ))}
              </ol>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function BracketCard({ match }: { match: BracketMatch }) {
  const { t } = useI18n();
  return (
    <article className={`dr-bmatch${match.bye ? " is-bye" : ""}`}>
      <BracketSide name={match.a} winner={match.winner === "a"} bye={match.bye && match.a === null} />
      <BracketSide name={match.b} winner={match.winner === "b"} bye={match.bye && match.b === null} />
      <p className="dr-bscore">{match.bye ? t("draw.byeNote") : (match.score ?? t("draw.unplayed"))}</p>
    </article>
  );
}

function BracketSide({ name, winner, bye }: { name: string | null; winner: boolean; bye: boolean }) {
  const { t } = useI18n();
  const label = name ?? (bye ? t("draw.bye") : t("draw.tbd"));
  return (
    <p className={`dr-bside${winner ? " is-win" : ""}${name ? "" : " is-tbd"}${bye ? " is-bye" : ""}`}>
      <span>{label}</span>
      {winner ? <em>{t("draw.winner")}</em> : null}
    </p>
  );
}

function SeedBadge({ seed }: { seed: number }) {
  const { t } = useI18n();
  return (
    <span className="dr-seed" title={t("draw.seed", { n: seed })}>
      [{seed}]
    </span>
  );
}

function roundLabel(
  rounds: MainDraw["rounds"],
  index: number,
  t: (key: MessageKey, vars?: Record<string, string | number>) => string,
): string {
  const fromEnd = rounds.length - 1 - index;
  const expected = 2 ** fromEnd;
  // Only use Final / Semi / Quarter / Round of N when this round has the match count of a full bracket.
  if (rounds[index].matches.length === expected) {
    if (fromEnd === 0) return t("draw.final");
    if (fromEnd === 1) return t("draw.semi");
    if (fromEnd === 2) return t("draw.quarter");
    return t("draw.roundOf", { n: expected * 2 });
  }
  return t("draw.roundN", { n: index + 1 });
}
