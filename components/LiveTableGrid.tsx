"use client";

import Link from "next/link";
import { useMemo } from "react";
import { setsWon, type CourtBoardData } from "@/lib/courts";
import { isRefereeScoreboardEnabled } from "@/lib/flags";
import type { MessageKey } from "@/lib/i18n";
import { overlayCourtScore } from "@/lib/score-sync";
import { useLiveCourtScores } from "@/lib/use-live-scores";
import { useI18n } from "./I18nProvider";

const STATUS_KEY = {
  live: "ct.status.live",
  warmup: "ct.status.warmup",
  free: "ct.status.free",
  unavailable: "ct.status.unavailable",
} as const satisfies Record<string, MessageKey>;

/**
 * "Live Meja": one card per table from the example board. Each card opens that table's score page
 * (/meja/N/skor). When the referee scoreboard flag is on, scores follow the referee in this browser.
 */
export default function LiveTableGrid({ data }: { data: CourtBoardData }) {
  const { t } = useI18n();
  const scoreboardOn = isRefereeScoreboardEnabled();
  const courtIds = useMemo(() => data.tables.map((table) => table.id), [data.tables]);
  const liveScores = useLiveCourtScores(courtIds, scoreboardOn);

  return (
    <section className="lt" id="live-meja" aria-labelledby="lt-title">
      <div className="wrap">
        <div className="lt-head">
          <h2 id="lt-title" className="lt-title">
            <span className="lt-dot" aria-hidden="true" />
            {t("lt.title")}
          </h2>
          <span className="badge b-sample">{t("ct.sampleBadge")}</span>
        </div>
        <p className="lt-note">{scoreboardOn ? t("lt.noteLive") : t("lt.noteOff")}</p>
        <ul className="lt-grid">
          {data.tables.map((raw) => {
            const table = scoreboardOn ? overlayCourtScore(raw, liveScores[raw.id]) : raw;
            const playable = table.match !== null && (table.status === "live" || table.status === "warmup");
            const [sa, sb] = setsWon(table.history);
            const showScore = playable && table.points !== null && (table.status === "live" || scoreboardOn);
            return (
              <li key={table.id}>
                {(() => {
                  const inner = (
                    <>
                  <span className="lt-card-top">
                    <span className="lt-name">{t("lt.table", { n: table.id })}</span>
                    <span className={`lt-status st-${table.status}`}>{t(STATUS_KEY[table.status])}</span>
                  </span>
                  {playable && table.match ? (
                    <>
                      <span className="lt-cat">
                        {table.match.category} · {table.match.round}
                      </span>
                      {showScore && table.points ? (
                        <span className="lt-score" key={`${table.points[0]}-${table.points[1]}-${sa}-${sb}`}>
                          <b>{table.points[0]}</b>
                          <span aria-hidden="true">–</span>
                          <b>{table.points[1]}</b>
                        </span>
                      ) : (
                        <span className="lt-score lt-score-none">–</span>
                      )}
                      {table.status === "live" || table.history.length > 0 ? (
                        <span className="lt-sets">
                          {t("sb.setsWord")} {sa}–{sb}
                        </span>
                      ) : null}
                    </>
                  ) : (
                    <span className="lt-idle">
                      {table.status === "unavailable"
                        ? table.reason === "light"
                          ? t("ct.reasonLight")
                          : t("ct.reasonNet")
                        : t("ct.freeText")}
                    </span>
                  )}
                  {playable && scoreboardOn ? (
                    <span className="lt-go">
                      {t("lt.open")} <span aria-hidden="true">›</span>
                    </span>
                  ) : playable ? (
                    <span className="lt-go lt-go-off">{t("lt.scoreOff")}</span>
                  ) : (
                    <span className="lt-go lt-go-off">{t("lt.noScore")}</span>
                  )}
                    </>
                  );
                  // Free or unavailable tables have no scoreboard, so their card is not a link.
                  return playable && scoreboardOn ? (
                    <Link className={`lt-card is-${table.status}`} href={`/meja/${table.id}/skor`}>
                      {inner}
                    </Link>
                  ) : (
                    <div className={`lt-card is-${table.status}`}>{inner}</div>
                  );
                })()}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
